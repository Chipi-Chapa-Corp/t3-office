package main

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/gorilla/websocket"
)

var defaultServer = "wss://t3-office.mercat-pumpkinseed.ts.net"

var accessPreference = []string{
	"full-access",
	"auto",
	"auto-accept-edits",
	"approval-required",
	"read-only",
}

type cliArgs struct {
	server  string
	pair    string
	t3      string
	token   string
	owner   string
	ownerID string
	name    string
	secret  string
}

type resolvedCreds struct {
	accessToken   string
	mcpToken      string
	suggestedName string
}

type tunnelMessage struct {
	Type        string            `json:"type"`
	HostName    string            `json:"hostName,omitempty"`
	OwnerName   string            `json:"ownerName,omitempty"`
	OwnerUserID string            `json:"ownerUserId,omitempty"`
	Secret      string            `json:"secret,omitempty"`
	HostID      string            `json:"hostId,omitempty"`
	ReqID       string            `json:"reqId,omitempty"`
	Method      string            `json:"method,omitempty"`
	Path        string            `json:"path,omitempty"`
	Headers     map[string]string `json:"headers,omitempty"`
	BodyBase64  string            `json:"bodyBase64,omitempty"`
	Status      int               `json:"status,omitempty"`
	Message     string            `json:"message,omitempty"`
	StreamID    string            `json:"streamId,omitempty"`
	IsBinary    bool              `json:"isBinary,omitempty"`
	DataBase64  string            `json:"dataBase64,omitempty"`
	Code        int               `json:"code,omitempty"`
	Reason      string            `json:"reason,omitempty"`
}

func parseArgs(argv []string) cliArgs {
	raw := make(map[string]string)
	for i := 0; i < len(argv); i++ {
		arg := argv[i]
		if !strings.HasPrefix(arg, "--") {
			continue
		}
		trimmed := arg[2:]
		if eq := strings.IndexByte(trimmed, '='); eq != -1 {
			raw[trimmed[:eq]] = trimmed[eq+1:]
		} else if i+1 < len(argv) && !strings.HasPrefix(argv[i+1], "--") {
			i++
			raw[trimmed] = argv[i]
		} else {
			raw[trimmed] = "1"
		}
	}
	return cliArgs{
		server:  strings.TrimRight(strings.TrimSpace(raw["server"]), "/"),
		pair:    strings.TrimSpace(raw["pair"]),
		t3:      strings.TrimRight(strings.TrimSpace(raw["t3"]), "/"),
		token:   strings.TrimSpace(raw["token"]),
		owner:   strings.TrimSpace(raw["owner"]),
		ownerID: strings.TrimSpace(raw["owner-id"]),
		name:    strings.TrimSpace(raw["name"]),
		secret:  strings.TrimSpace(raw["secret"]),
	}
}

func parsePairing(input string) (string, string, error) {
	trimmed := strings.TrimSpace(input)
	if trimmed == "" {
		return "", "", errors.New("empty pairing link")
	}
	if !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		return "http://127.0.0.1:3773", trimmed, nil
	}
	parsed, err := url.Parse(trimmed)
	if err != nil {
		return "", "", fmt.Errorf("invalid pairing URL: %w", err)
	}
	hashParams, _ := url.ParseQuery(strings.TrimPrefix(parsed.Fragment, "#"))
	queryParams := parsed.Query()
	rawToken := firstNonEmpty(
		hashParams.Get("token"),
		hashParams.Get("code"),
		queryParams.Get("token"),
		queryParams.Get("code"),
		hashParams.Get("pairingToken"),
		queryParams.Get("pairingToken"),
	)
	if rawToken == "" {
		return "", "", errors.New("pairing link is missing token parameter")
	}
	baseOrigin := parsed.Scheme + "://" + parsed.Host
	if hostParam := strings.TrimSpace(queryParams.Get("host")); hostParam != "" {
		hp, herr := url.Parse(hostParam)
		if herr != nil || (hp.Scheme != "http" && hp.Scheme != "https") {
			return "", "", errors.New("invalid host parameter in pairing link")
		}
		baseOrigin = hp.Scheme + "://" + hp.Host
	}
	return strings.TrimRight(baseOrigin, "/"), rawToken, nil
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if t := strings.TrimSpace(v); t != "" {
			return t
		}
	}
	return ""
}

func randomBytes(n int) []byte {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return b
}

func postJSON(client *http.Client, targetURL string, bearer string, payload any) (int, []byte, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return 0, nil, err
	}
	req, err := http.NewRequest(http.MethodPost, targetURL, bytes.NewReader(body))
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	res, err := client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	return res.StatusCode, data, err
}

func postForm(client *http.Client, targetURL string, form url.Values) (int, []byte, error) {
	req, err := http.NewRequest(http.MethodPost, targetURL, strings.NewReader(form.Encode()))
	if err != nil {
		return 0, nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	res, err := client.Do(req)
	if err != nil {
		return 0, nil, err
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	return res.StatusCode, data, err
}

func resolveLocalCredentials(client *http.Client, baseURL, rawToken, clientLabel string) resolvedCreds {
	accessToken := rawToken
	tokenTypes := []string{
		"urn:t3:params:oauth:token-type:environment-bootstrap",
		"urn:t3:params:oauth:token-type:pairing-bootstrap",
	}
	for _, tt := range tokenTypes {
		form := url.Values{}
		form.Set("grant_type", "urn:ietf:params:oauth:grant-type:token-exchange")
		form.Set("subject_token", rawToken)
		form.Set("subject_token_type", tt)
		status, data, err := postForm(client, baseURL+"/oauth/token", form)
		if err == nil && status >= 200 && status < 300 {
			var parsed struct {
				AccessToken string `json:"access_token"`
			}
			if json.Unmarshal(data, &parsed) == nil && parsed.AccessToken != "" {
				accessToken = parsed.AccessToken
				break
			}
		}
	}

	suggestedName := ""
	if req, err := http.NewRequest(http.MethodGet, baseURL+"/.well-known/t3/environment", nil); err == nil {
		req.Header.Set("Authorization", "Bearer "+accessToken)
		if res, derr := client.Do(req); derr == nil {
			defer res.Body.Close()
			if res.StatusCode >= 200 && res.StatusCode < 300 {
				var env struct {
					Label string `json:"label"`
				}
				if json.NewDecoder(res.Body).Decode(&env) == nil {
					suggestedName = strings.TrimSpace(env.Label)
				}
			}
		}
	}

	mcpToken := mintMcpToken(client, baseURL, accessToken, clientLabel)
	return resolvedCreds{
		accessToken:   accessToken,
		mcpToken:      mcpToken,
		suggestedName: suggestedName,
	}
}

func mintMcpToken(client *http.Client, baseURL, accessToken, clientLabel string) string {
	verifier := base64.RawURLEncoding.EncodeToString(randomBytes(32))
	sum := sha256.Sum256([]byte(verifier))
	challenge := base64.RawURLEncoding.EncodeToString(sum[:])
	redirectURI := "http://127.0.0.1/callback"
	resource := baseURL + "/mcp"

	status, regData, err := postJSON(client, baseURL+"/oauth/mcp/register", "", map[string]any{
		"client_name":                clientLabel,
		"redirect_uris":              []string{redirectURI},
		"grant_types":                []string{"authorization_code"},
		"response_types":             []string{"code"},
		"token_endpoint_auth_method": "none",
	})
	if err != nil || status < 200 || status >= 300 {
		return ""
	}
	var reg struct {
		ClientID string `json:"client_id"`
	}
	if json.Unmarshal(regData, &reg) != nil || reg.ClientID == "" {
		return ""
	}

	state := hex.EncodeToString(randomBytes(12))
	status, apprData, err := postJSON(client, baseURL+"/oauth/mcp/approval", accessToken, map[string]any{
		"clientId":            reg.ClientID,
		"redirectUri":         redirectURI,
		"state":               state,
		"codeChallenge":       challenge,
		"codeChallengeMethod": "S256",
		"resource":            resource,
		"scope":               "orchestration:read orchestration:operate",
	})
	if err != nil || status < 200 || status >= 300 {
		return ""
	}
	var appr struct {
		CsrfToken      string   `json:"csrfToken"`
		OneClickAccess []string `json:"oneClickAccess"`
	}
	if json.Unmarshal(apprData, &appr) != nil {
		return ""
	}

	accessLevel := "full-access"
	if len(appr.OneClickAccess) > 0 {
		allowed := make(map[string]bool, len(appr.OneClickAccess))
		for _, a := range appr.OneClickAccess {
			allowed[a] = true
		}
		picked := ""
		for _, pref := range accessPreference {
			if allowed[pref] {
				picked = pref
				break
			}
		}
		if picked != "" {
			accessLevel = picked
		} else {
			accessLevel = appr.OneClickAccess[0]
		}
	}

	decisionBody := map[string]any{
		"clientId":            reg.ClientID,
		"redirectUri":         redirectURI,
		"state":               state,
		"codeChallenge":       challenge,
		"codeChallengeMethod": "S256",
		"resource":            resource,
		"scope":               "orchestration:read orchestration:operate",
		"decision":            "approve",
		"accessLevel":         accessLevel,
	}
	if appr.CsrfToken != "" {
		decisionBody["csrfToken"] = appr.CsrfToken
	}

	status, decData, err := postJSON(client, baseURL+"/oauth/mcp/decision", accessToken, decisionBody)
	if err != nil || status < 200 || status >= 300 {
		return ""
	}
	var dec struct {
		RedirectTo string `json:"redirectTo"`
	}
	if json.Unmarshal(decData, &dec) != nil || dec.RedirectTo == "" {
		return ""
	}
	redirURL, err := url.Parse(dec.RedirectTo)
	if err != nil {
		return ""
	}
	code := redirURL.Query().Get("code")
	if code == "" {
		return ""
	}

	form := url.Values{}
	form.Set("grant_type", "authorization_code")
	form.Set("client_id", reg.ClientID)
	form.Set("redirect_uri", redirectURI)
	form.Set("code", code)
	form.Set("code_verifier", verifier)
	form.Set("resource", resource)

	status, tokData, err := postForm(client, baseURL+"/oauth/mcp/token", form)
	if err != nil || status < 200 || status >= 300 {
		return ""
	}
	var tok struct {
		AccessToken string `json:"access_token"`
	}
	if json.Unmarshal(tokData, &tok) != nil {
		return ""
	}
	return tok.AccessToken
}

type safeConn struct {
	conn *websocket.Conn
	mu   sync.Mutex
}

func (s *safeConn) writeJSON(v any) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = s.conn.SetWriteDeadline(time.Now().Add(20 * time.Second))
	return s.conn.WriteJSON(v)
}

func (s *safeConn) writeMessage(msgType int, data []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	_ = s.conn.SetWriteDeadline(time.Now().Add(20 * time.Second))
	return s.conn.WriteMessage(msgType, data)
}

func (s *safeConn) writeControl(msgType int, data []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.conn.WriteControl(msgType, data, time.Now().Add(5*time.Second))
}

func toWebSocketURL(raw string) string {
	trimmed := strings.TrimRight(strings.TrimSpace(raw), "/")
	if strings.HasPrefix(trimmed, "https://") {
		trimmed = "wss://" + strings.TrimPrefix(trimmed, "https://")
	} else if strings.HasPrefix(trimmed, "http://") {
		trimmed = "ws://" + strings.TrimPrefix(trimmed, "http://")
	}
	if !strings.HasSuffix(trimmed, "/ws/tunnel") {
		trimmed += "/ws/tunnel"
	}
	return trimmed
}

func runSession(
	ctx context.Context,
	httpClient *http.Client,
	wsURL string,
	baseURL string,
	creds resolvedCreds,
	hostName string,
	owner string,
	ownerID string,
	secret string,
) (bool, error) {
	dialer := websocket.Dialer{
		HandshakeTimeout: 15 * time.Second,
	}
	conn, _, err := dialer.DialContext(ctx, wsURL, nil)
	if err != nil {
		return false, err
	}
	tunnel := &safeConn{conn: conn}

	var streamsMu sync.Mutex
	streams := make(map[string]*safeConn)

	closeAllStreams := func() {
		streamsMu.Lock()
		for id, st := range streams {
			_ = st.conn.Close()
			delete(streams, id)
		}
		streamsMu.Unlock()
	}

	defer func() {
		closeAllStreams()
		_ = conn.Close()
	}()

	stopDone := make(chan struct{})
	go func() {
		select {
		case <-ctx.Done():
			_ = tunnel.writeControl(
				websocket.CloseMessage,
				websocket.FormatCloseMessage(websocket.CloseNormalClosure, "client exit"),
			)
			_ = conn.Close()
		case <-stopDone:
		}
	}()
	defer close(stopDone)

	pingTicker := time.NewTicker(25 * time.Second)
	defer pingTicker.Stop()
	go func() {
		for {
			select {
			case <-pingTicker.C:
				if err := tunnel.writeControl(websocket.PingMessage, nil); err != nil {
					return
				}
			case <-stopDone:
				return
			}
		}
	}()

	if err := tunnel.writeJSON(tunnelMessage{
		Type:        "tunnel_hello",
		HostName:    hostName,
		OwnerName:   owner,
		OwnerUserID: ownerID,
		Secret:      secret,
	}); err != nil {
		return false, err
	}

	for {
		_, raw, err := conn.ReadMessage()
		if err != nil {
			var closeErr *websocket.CloseError
			if errors.As(err, &closeErr) {
				if closeErr.Code == 1008 || closeErr.Code == 4000 || closeErr.Code == 4001 {
					fmt.Fprintf(os.Stderr, "[t3-office] Disconnected by server (%d: %s)\n", closeErr.Code, closeErr.Text)
					return true, nil
				}
			}
			return false, err
		}

		var msg tunnelMessage
		if json.Unmarshal(raw, &msg) != nil {
			continue
		}

		switch msg.Type {
		case "tunnel_welcome":
			fmt.Printf("[t3-office] Connected \"%s\" as %s (id: %s) — press Ctrl+C to stop\n", hostName, owner, msg.HostID)

		case "http_req":
			reqMsg := msg
			go handleHTTPProxy(httpClient, tunnel, baseURL, creds, reqMsg)

		case "ws_open":
			openMsg := msg
			go handleWSOpen(ctx, tunnel, baseURL, creds, openMsg, &streamsMu, streams)

		case "ws_frame":
			streamsMu.Lock()
			localSt := streams[msg.StreamID]
			streamsMu.Unlock()
			if localSt == nil {
				continue
			}
			data, derr := base64.StdEncoding.DecodeString(msg.DataBase64)
			if derr != nil {
				continue
			}
			frameType := websocket.TextMessage
			if msg.IsBinary {
				frameType = websocket.BinaryMessage
			}
			_ = localSt.writeMessage(frameType, data)

		case "ws_close":
			streamsMu.Lock()
			localSt := streams[msg.StreamID]
			delete(streams, msg.StreamID)
			streamsMu.Unlock()
			if localSt != nil {
				code := msg.Code
				if code == 0 {
					code = websocket.CloseNormalClosure
				}
				_ = localSt.writeControl(
					websocket.CloseMessage,
					websocket.FormatCloseMessage(code, msg.Reason),
				)
				_ = localSt.conn.Close()
			}
		}
	}
}

func handleHTTPProxy(
	client *http.Client,
	tunnel *safeConn,
	baseURL string,
	creds resolvedCreds,
	msg tunnelMessage,
) {
	var bodyReader io.Reader
	if msg.BodyBase64 != "" {
		decoded, err := base64.StdEncoding.DecodeString(msg.BodyBase64)
		if err != nil {
			_ = tunnel.writeJSON(tunnelMessage{Type: "http_err", ReqID: msg.ReqID, Message: err.Error()})
			return
		}
		bodyReader = bytes.NewReader(decoded)
	}

	req, err := http.NewRequest(msg.Method, baseURL+msg.Path, bodyReader)
	if err != nil {
		_ = tunnel.writeJSON(tunnelMessage{Type: "http_err", ReqID: msg.ReqID, Message: err.Error()})
		return
	}
	for k, v := range msg.Headers {
		if strings.EqualFold(k, "host") || strings.EqualFold(k, "content-length") {
			continue
		}
		req.Header.Set(k, v)
	}
	tokenToUse := creds.accessToken
	if strings.HasPrefix(msg.Path, "/mcp") && creds.mcpToken != "" {
		tokenToUse = creds.mcpToken
	}
	req.Header.Set("Authorization", "Bearer "+tokenToUse)

	res, err := client.Do(req)
	if err != nil {
		_ = tunnel.writeJSON(tunnelMessage{Type: "http_err", ReqID: msg.ReqID, Message: err.Error()})
		return
	}
	defer res.Body.Close()

	resBody, err := io.ReadAll(res.Body)
	if err != nil {
		_ = tunnel.writeJSON(tunnelMessage{Type: "http_err", ReqID: msg.ReqID, Message: err.Error()})
		return
	}
	outHeaders := make(map[string]string, len(res.Header))
	for k, vals := range res.Header {
		if len(vals) > 0 {
			outHeaders[strings.ToLower(k)] = strings.Join(vals, ", ")
		}
	}
	_ = tunnel.writeJSON(tunnelMessage{
		Type:       "http_res",
		ReqID:      msg.ReqID,
		Status:     res.StatusCode,
		Headers:    outHeaders,
		BodyBase64: base64.StdEncoding.EncodeToString(resBody),
	})
}

func handleWSOpen(
	ctx context.Context,
	tunnel *safeConn,
	baseURL string,
	creds resolvedCreds,
	msg tunnelMessage,
	streamsMu *sync.Mutex,
	streams map[string]*safeConn,
) {
	localWSBase := baseURL
	if strings.HasPrefix(localWSBase, "https://") {
		localWSBase = "wss://" + strings.TrimPrefix(localWSBase, "https://")
	} else if strings.HasPrefix(localWSBase, "http://") {
		localWSBase = "ws://" + strings.TrimPrefix(localWSBase, "http://")
	}

	reqHeaders := http.Header{}
	for k, v := range msg.Headers {
		lk := strings.ToLower(k)
		if lk == "host" || lk == "upgrade" || lk == "connection" || strings.HasPrefix(lk, "sec-websocket-") {
			continue
		}
		reqHeaders.Set(k, v)
	}
	if reqHeaders.Get("Authorization") == "" && creds.accessToken != "" {
		reqHeaders.Set("Authorization", "Bearer "+creds.accessToken)
	}

	dialer := websocket.Dialer{HandshakeTimeout: 10 * time.Second}
	localConn, _, err := dialer.DialContext(ctx, localWSBase+msg.Path, reqHeaders)
	if err != nil {
		_ = tunnel.writeJSON(tunnelMessage{
			Type:     "ws_close",
			StreamID: msg.StreamID,
			Code:     1011,
			Reason:   err.Error(),
		})
		return
	}

	st := &safeConn{conn: localConn}
	streamsMu.Lock()
	streams[msg.StreamID] = st
	streamsMu.Unlock()

	if err := tunnel.writeJSON(tunnelMessage{
		Type:     "ws_opened",
		StreamID: msg.StreamID,
	}); err != nil {
		streamsMu.Lock()
		delete(streams, msg.StreamID)
		streamsMu.Unlock()
		_ = localConn.Close()
		return
	}

	for {
		mt, data, rerr := localConn.ReadMessage()
		if rerr != nil {
			code := 1000
			reason := ""
			var ce *websocket.CloseError
			if errors.As(rerr, &ce) {
				code = ce.Code
				reason = ce.Text
			}
			streamsMu.Lock()
			delete(streams, msg.StreamID)
			streamsMu.Unlock()
			_ = tunnel.writeJSON(tunnelMessage{
				Type:     "ws_close",
				StreamID: msg.StreamID,
				Code:     code,
				Reason:   reason,
			})
			_ = localConn.Close()
			return
		}
		_ = tunnel.writeJSON(tunnelMessage{
			Type:       "ws_frame",
			StreamID:   msg.StreamID,
			IsBinary:   mt == websocket.BinaryMessage,
			DataBase64: base64.StdEncoding.EncodeToString(data),
		})
	}
}

func promptLine(reader *bufio.Reader, label string) string {
	fmt.Print(label)
	line, _ := reader.ReadString('\n')
	return strings.TrimSpace(line)
}

func main() {
	args := parseArgs(os.Args[1:])
	if args.server == "" {
		args.server = defaultServer
	}

	reader := bufio.NewReader(os.Stdin)
	if args.pair == "" && args.token == "" {
		fmt.Println("T3 Office Connector (zero-dependency)")
		args.pair = promptLine(reader, "Paste T3 pairing link: ")
		if args.owner == "" {
			args.owner = promptLine(reader, "Your display name: ")
		}
	}

	if args.owner == "" {
		args.owner = "User"
	}

	baseURL := args.t3
	rawToken := args.token
	if args.pair != "" {
		parsedURL, parsedToken, err := parsePairing(args.pair)
		if err != nil {
			fmt.Fprintf(os.Stderr, "[t3-office] %v\n", err)
			os.Exit(1)
		}
		baseURL = parsedURL
		rawToken = parsedToken
	}

	if args.server == "" || baseURL == "" || rawToken == "" {
		fmt.Fprintln(os.Stderr, "Usage: t3-office-link --server=wss://host --pair=<T3_PAIRING_LINK> --owner=<NAME>")
		os.Exit(1)
	}

	httpClient := &http.Client{Timeout: 30 * time.Second}
	fmt.Printf("[t3-office] Connecting to local T3 at %s...\n", baseURL)
	creds := resolveLocalCredentials(httpClient, baseURL, rawToken, fmt.Sprintf("T3 Office (%s)", args.owner))
	hostName := args.name
	if hostName == "" {
		if creds.suggestedName != "" {
			hostName = creds.suggestedName
		} else {
			hostName = fmt.Sprintf("%s's T3", args.owner)
		}
	}

	wsURL := toWebSocketURL(args.server)
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	for {
		terminal, err := runSession(ctx, httpClient, wsURL, baseURL, creds, hostName, args.owner, args.ownerID, args.secret)
		if ctx.Err() != nil || terminal {
			fmt.Println("[t3-office] Stopped.")
			return
		}
		if err != nil {
			fmt.Fprintf(os.Stderr, "[t3-office] Tunnel disconnected (%v) — reconnecting in 3s...\n", err)
		}
		select {
		case <-ctx.Done():
			fmt.Println("[t3-office] Stopped.")
			return
		case <-time.After(3 * time.Second):
		}
	}
}
