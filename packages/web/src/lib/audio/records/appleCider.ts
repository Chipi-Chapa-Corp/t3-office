import type { Score } from "../record.ts";

export const APPLE_CIDER: Score = {
  bpm: 100.01,
  beatsPerBar: 4,
  bars: 28,
  width: 0.7,
  gain: 0.55,
  parts: [
    {
      instrument: {
        attack: 0.0084,
        release: 0.0095,
        tail: 0.11,
        damping: 0.7,
        octaves: [
          { decay: 1.4, partials: [1, 0.43, 0.15, 0.049, 0.064, 0.023, 0.033, 0.013, 0.0084, 0.02, 0.047, 0.004, 0.033, 0.012] },
          { decay: 0.84, partials: [1, 0.21, 0.063, 0.034, 0.048, 0.015, 0.038, 0.011, 0.0066, 0.061, 0.03, 0.0031, 0.019, 0.011] },
          { decay: 0.29, partials: [1, 0.091, 0.014, 0.0099, 0.026, 0.0048, 0.019, 0.0037, 0.0022, 0.01, 0.0085, 0.0011, 0.0047, 0.0035] },
          { decay: 0.25, partials: [1, 0.08, 0.011, 0.0083, 0.025, 0.0039, 0.016, 0.0031, 0.0019, 0.0074, 0.006, 0.0009, 0.0037, 0.0029] },
          { decay: 36, partials: [1, 0.083, 0.011, 0.0083, 0.029, 0.0039, 0.015, 0.003, 0.0018, 0.0068, 0.0055, 0.00089, 0.0036, 0.0029] },
          { decay: 0.2, partials: [1, 0.087, 0.011, 0.0083, 0.03, 0.0039, 0.014, 0.003, 0.0018, 0.0065, 0.0053, 0.00089, 0.0036, 0.0029] },
          { decay: 0.2, partials: [1, 0.087, 0.011, 0.0083, 0.03, 0.0039, 0.014, 0.003, 0.0018, 0.0065, 0.0053, 0.00089, 0.0036, 0.0029] },
          { decay: 0.2, partials: [1, 0.087, 0.011, 0.0083, 0.03, 0.0039, 0.014, 0.003, 0.0018, 0.0065, 0.0053, 0.00089, 0.0036, 0.0029] },
        ],
        knock: [[0.078, 0.12], [0.05, 0.25], [0.044, 0.25], [0.038, 0.11], [0.018, 0.062], [0.0096, 0.0095], [0.0026, 0.0033], [0.0045, 0.0039]],
      },
      notes:
        "~fAK`~5>IJxQC[%AFaD>9Y/5;</8GMG62S#85L;^?I/02a$9WA.5GP$4/8/9,@HATH-5BI$@94E96L$03T&46N$@KA+8GK.9?V1>VF0ELLF9`A.5>C<44T.-3D#1M;#9PG$&Q1+,IR#6TV%;QP.(N6'4K;,/3E&(?5%4:>.-K3+5HN%-A.&9HPC&P1$2L:#9JI4&85B-L.(-Lh.-8/B&L1#1M?$9[J,6ZZ)&Q=-(K4%4;=-4>2#;DG.-L7'-I8*5<D%-@1*7DY>&M9$2K9$9JF&&N^.&=4C9BL$-L/2-:5'8DP?&V8#1M@$2YQ#>@E7(BL(4>;$(K3/(RW$4;7--L5)-Ld)-@3F2K?$&L30&G`E-K1#9@D2-A6B-H[$&K5#1MB$2YJ1&?9-(L4&4I>$(UU-(@6-9AX$-L4/->5#9JX*7DY>&NB$2K:(&I8(7FZ(&GdD-L1#9AJ2-<7C&R7$2L?<(A6$4=;=&``18:L'2FL08IUP2HN45?M$-QQ$9WL'-SM-65a*-<R(-=T-9HX+)3X$08O&$MP)@*@,9BR,$LJ+5:F#<EW4+QI$7UM095S47HC+7FR%&$e'2UE82GK@)US.5=S*5RP$)K]186L))>O.#d]3-[e=2LU%>TA%2=:(2.;+(9O#,7P%2I^#79J+1JG#2I@+,CR#8bM%9GR(66N,6QT'69:/6VU+6@<,,?J*6+E*-QM#9W?'-;9%5<I.-N_,-B;%9;>)24?$'/D.7^R$>4M$'/R%4RE'4><&2AG$:CR52HF#5HG04/9+-ID)-27-1JQ$2:7-+LV)8FL$9D@$-A;)-5>'2Q`$75L$>U>%2?:29TC%-I@31ER$>FC%2@9*2*:&-J@$9JK,'BL#6NR(0LX%4;9(4AI'1^Z)-UU'-A:#9DE1*IK$+=;11FJ#2EA*2Kd&-BT,&A>#1NI12>:22HO+1JG#2JK(27<'9=A$(Ah.6RT'6?826HS,6>;+0?N*6)@+-P:#9QA(5<I69WH$-C=+24?$'.C/>5J$*5T#--M#4TE(4@<'2AH65HH0309+-IF$8CI#9@C(-28+2AB%1JR'2CJ08EI$-B:#9MK0>V@%2=<'24>.-J?$9SE52C;#>GD)29A&-ER(->;$9>=&-EH''BN)3GI%4<;'4AO$(,l0-<:)-6;+*IL$+=<)12V,2::*29C-7BA$*BG#+A<",
    },
    {
      instrument: {
        attack: 0.004,
        release: 0.0093,
        tail: 0.26,
        damping: 0.21,
        octaves: [
          { decay: 0.98, partials: [1, 0.41, 0.43, 0.063, 0.046, 0.016, 0.087, 0.042, 0.043, 0.09, 0.07, 0.013, 0.024, 0.045] },
          { decay: 0.12, partials: [1, 0.38, 0.17, 0.041, 0.031, 0.0099, 0.04, 0.031, 0.027, 0.047, 0.037, 0.0077, 0.014, 0.028] },
          { decay: 0.23, partials: [1, 0.13, 0.061, 0.046, 0.037, 0.011, 0.031, 0.06, 0.02, 0.11, 0.042, 0.0075, 0.01, 0.039] },
          { decay: 0.18, partials: [1, 0.4, 0.52, 0.37, 0.061, 0.041, 0.13, 0.2, 0.092, 0.22, 0.13, 0.034, 0.13, 0.19] },
          { decay: 0.39, partials: [1, 0.068, 0.24, 0.04, 0.47, 0.043, 0.37, 0.13, 0.21, 0.048, 0.1, 0.03, 0.061, 0.01] },
          { decay: 0.43, partials: [1, 0.14, 0.51, 0.048, 0.44, 0.16, 0.13, 0.039, 0.054, 0.046, 0.038, 0.02, 0.029, 0.01] },
          { decay: 0.15, partials: [1, 0.19, 0.13, 0.023, 0.071, 0.051, 0.065, 0.017, 0.025, 0.021, 0.017, 0.0093, 0.013, 0.0047] },
          { decay: 0.57, partials: [1, 0.11, 0.066, 0.015, 0.047, 0.034, 0.043, 0.011, 0.016, 0.014, 0.011, 0.0062, 0.0087, 0.0031] },
        ],
        knock: [[0.27, 0.049], [0.27, 0.051], [0.2, 0.031], [0.083, 0.082], [0.063, 0.12], [0.09, 0.063], [0.065, 0.031], [0.026, 0.044]],
      },
      notes:
        "$@Mh~'@DP;b:mTDEZ:ELT$>9W$@H]L^?bAEJU;=If#>7Y#EMW#IMZ&@H`iDJV&@Fk7:GY#@YP$=?a#ETH#IHS#LXc#SVj#XPd#jNf0*7h$@RK+@SR%GRR#ZR_#pQ_%@F],9AW#IJP#]E`$UGZ(G#W)EMQ#JWL/:<L#>NJ$QRS#UZ]#XSl#jOc$ITO$EAL,E#Y.XGb$:<K#Q^U%EWS-EPd#IDP#mSd-8PZ&*@j#@RD/8SQ#GNQ#ZYX-:KY$IGK$]C]&UG]%G.[)EXS#JMR$BWP/95M#:<O#EaG#X[]$^Km-5BI$SNV(7AT#8DH#mH^$@M>$GMP#ZIV(@:M%DHT%nTc$@@U)IIU$95I#:=Q#ESE-5HH$iB[$STU$LUM-@NJ$GNR#ZXX.O8]$IIM#QZW-97a#:Bb$JMP$>Vk#EAQ.>%A#QSO#U_]#XRb$jQZ.E#S/E[E$96N#:<Q$XQg'^Ac)EYE#IJR#LWm$mW^.5>I$SSY%@R<-8WP#9;U#ZNY$GWP+]I[%IHR$7/Q$UEZ$^#M-Q9K$2[:#ELV->G=#BFI$QJV#V<Y#X>b'2WH)]#=$S;]$;LH#@XB.Z;b#]>m#i#?$L7S/IOY#LRc$ERK,LUK$^#A/pZ[$GPR$Z][%@=T,]CX$UCX--HS$>S?-,GT%B&@#^2J$QRV$U``1E[l*Q;O#X^f%ETP,ESQ#IPV2@R=.ZY[#o>M$GJT'nL^)LJ[#]C]%IHV'eYU)1M;#EUP#G@Y#JLV#LQS$BWY/AaR#jKR$EPN.@[I$;VW(DKF&@]H#ZG_-G>[%jN^&ECH#IJX0@V>.@+Q#ZX^$GRT-UH^$]DZ.EMQ$1LA#>SA#B>_-C<N$bJj$B#?$XOc#^=f$ENR#QGV#U^^-jR`.Q<P#XPk$EZM#l=Y-ETj#IEV%j#@,2FZ%5GO%@LB-@#J$ZW]#pLb$GCW.NEc$IJ[#e@W-1M?#LWU#QNY$>@B#EMH$9XH)+ZW'VFW$BEA#j2?$^G^&2QA%8?Q#UN^#lGL)9QR#LOM#]S`$@X=#DNF%IIM%`#K)87O$GFK#SZ_$;EL)@DH'=7[#jHJ$EDL#INX#QRb)X`k(@RF#LTP#b4b'9HV+L#N$pZ`$GPX#Zf`-UE`#eCg$IFb#]Ca$QAh--OU#1Lj#E@P#JXY$>Z?.B#=#C;P$^>T$ETT#QRW#X[e$Ufd,QTa/Q7L%EVV.EWO#ICR,2Ka%5JX#e#C%LTY-9GT$GDX#ZO_#eIe#pQ`.]Db$e<]$IH`.2YT#>PB#BX]-6Sb$b3R$AaS$ESS#XXb$9TN-GQT#LTP(DLG%8<O$@GI#S]_%ZGc%J#S/EBJ#IJY.5AH&@RC,@7P$GWZ$ZO`-K>j$]B_$UE]&cZh+1L@#E=N%>[F+,H[$B7I#C:P%QSU#^#A$U]`7XUd$C6]$94R#gAa$EPR-EJI#ICT#L^V/30P%@L@#SR`$L]W*9RT%ZY_$E_Z#pId$GBZ%@1a+lWa%]Bb$UYd,LPS$9BH#o<X$>?B#B?O+-O]%7PY#<He#VF[#^Ji#l#=$BFE'2?@*]Md$L<J#WMe$DNG#IJJ$;=K)4DM%?>X%91K#GGG#ZT`#eA_$8>S%SF]'^T_(9WR#EYR#Q[X#VS`$8ER#>`J$CLJ#ORS#XU^$'f[+9IQ$:6Q#Q#T$EVQ&l#S%A7X#CQJ$g^X)jcW'^NZ$>UO#JRV$ZSX'A#R#p#I$GE^$SDW$`Bf$O>N*nMT$7?O$>ZE$BRB#JFR#NUT#QWP$EGR#USZ#XRX$^HV'9[N+ZNg&>QJ#JPV(^]j)QNY$N>[#VJ`'BGX$7?W#pNa%GCX#Sf^$2BL$9YV$Z@]*:SY#UV[$LUO$E=L#IU]#QVV$@aA*QLb(EAV&Q:P#XJh%EAT$@PQ,Q@c%L;g(-ES#@*P#ZFc$GC]'^#Y*89@#;7R#OZV#`Vb$@WB#XTa$7CM#CMK$<U[#iU`$LQO%HEU'[Pb)0N]$C#O$6`a'ASc$MAg$7[R$CBM-0IS#SZ^$@GA#LEQ$4@Y)[Ob(ZZY$8[T#>]A#CRJ#GQ_#cM`$lVi&7UX+Q#X'p>c%G2M&OHV$CQK$SJ_&JNW*B9Z$7HO#OHS%CGI-Z7Y$'fU#>VA#QaX#X_c$BVD$E_Q#^#F&JEU,^Yf'7MP#BQF#NYX$ULc&2GE$QMU$9RO#>NL$ERO'8NY#B#J$GHZ#SI](ENM$B#A#cB_)B(J#b>i$k=f(6WR#AV?$*TZ#QKT#iX^$EFO#TV[#XX`#`Uc$<UV#HNZ.LJY'9BX$N?R$HC]$Ef]%AdM#ONY$8;L$CNK#VLf$PNb-93R#Qdc$eO^#i^[$LIX#`Xl,LLJ#^=_$5[O#9RR#@6>#EKN#QYd%I9[#UaZ%=Pi(I=Q'L9U)Q$V%-[`%EZR#QcW&IM_#^Yl'Q#R'4JN$57M#LJT&@AN,CS^#G@a$VVX%1JK#BaF,^Og$(2V#QCX(09P$9@e#@7T#B_G#L@O#UTj)bBi$NQK$):f#JEX'JAU(L9^$(I`#*@L#Q_J#Xdd$nOW(BXI$Ufc(L4Q$@JQ#IAV#RRY$NKG'U<R%=EQ#I#E&/3X%QZL$EFQ&5NN#IE`#S8U%J9e$UVK#i[P&]Rg&.7`'BCE('QZ#0?H$QYH$EQR$X_l%N>]$56N*ETR#LJ_#]Tc$9WI$=LO$@]O'@HE'(6M%L<I#UD[((3F#+5H#N8I$=OM(ZDd$QAJ$GF`#eM]%UQ]%I;V')7K%L=C$`Se(Q>U$N4G%8NQ%SLQ%DQL#iNN$.(I#UAF$@TH#LUM$G@R#S#K*(AL#.@I#SOM$Qd[#gAU$;VQ#NOY(>c^#@5C#LIN$UBY(QEM*@GB&PD]#WF[%8SM#9NN#DAH#LDH#Z^]%UBY$0UM#G[Q'EaO#QdV'SOW%>_E$9CQ#V]X$@CJ$8UM%OTV$CWL&)CW%JFR$>^I(1JN#CPM#EGX#LFO#SPY#bcb$7NO#G<Y%V_]'NBI''T^$(KT'B4S$@RO#CYO#OJV#QZI(>$N*`Bm#iDh$1JP$>UF#BVF#NBF&EWQ$QWN$93U#:dY#X^a'*7Y#gAW$S8O$([T$>6C'6HV#NMS#UP[%BOG%VOH&Q#M#nX`(S^Z#XVb$EWJ$GH^'(5I$1EH#LWP&UUP%Z?d#bWZ)IQY#QVP#S^^$`J_$LYG#g#>%XKV$eD_%Q6F')#I#V]d$5NK*b;Z$N7F'QBI(LYZ%9XN#@XL(Y@^#^Xc#g5c$JDT$@WH#LWK$cNa$SYa%b=X$Q@V$5f]#N1C';WM#SWL$@TB#B5I$CRL#LHN#X>T$OMU#U5G#i8L'7DB#N>S#ZAW$bBP$g@O&4JI#QN[$@CF#S/E$ec]$X:T$`>U#iCW%U8N$1FE%@KM'Q<I&gO^%A#A$8TS#SMT#ZZ](V9W#m4a$U=X$9GQ#L>F#iRV$`IX'&:@#NGL#X>W#b[]$Qf]$SWZ%-^X%>TA$CUM#ZLX$OVP#VQ[#bIS&><C$LM[(,2T$8>M#SU]$CQP#J=G#NWT([:Y#`=`#cNe$L*A'L>U%bbb$+T]#NQJ#kP[$^AT$Q`U$V=c)Q_I#eRV$(AP#*AN#8HM$nXQ'V7]$C?L%NLK&L4K%@<P#IEM$'<f#NKF#b_h#kKX$^QT&Q^R$=JM&8:T$'ai#@2K$:9V$QZN$EFR#Xam#Z:W&5OU#BJS#g>g%iOL%U^K$QLZ)ZGe#e]T%NP[$BCF'(?L#0?H$D4X#QYI$UCO#bXV$ERT#X^d&ITe$UNX(ERR#]Ld$LJY$=MP'S``((CP&L;G#QRR$^:V'(4I#+5F#=PN#N8K#k8[$g5`'QNJ$ZFc#n?T$URQ#eQZ$Gde&LZZ$IGZ#U0J&Y<d$)6O%44L#`Ta$L;B$QS]#^9Q'S^Q#b:Y#k8Z$N4H&8QS#g:]&DUM#S$C$@QA#LTN#PU`#UAF#iUP%ePP+(@P#*1D#.0A#;XP#SPM$NRZ#V@L#gAT%c=M%B<Q$4-B#LPN'UMM%QEK%bCP$UJ]%>b[$'NS$@GE%WHc%37G#P;U$9AK#DAK#LCP#pKc$,>C#ZU^#`<U%GQg%=cZ$N:Z$EOP#b4R$QfV#U#A%nVZ%JZU#Q4L#V^W$>_F#SQV%@BL&N1I#[Uf%C_M%)7O#^8b&J6P(1JH#EGW#SO[%7QM#OOW'L<N#`Na$Q`W((KW#,2L#NYR'B5S$@TS$70C#OET#QPI#eQT$ZQP&b^]$E]b&5Il$L#K#iEg%bQc%>VB#BTG$NEF#kBW%^@R$QON$EZQ#XXb(Q<I$']W#@IW#G7b$>9L#`Me$N@S#eIY&UU`$60G#@DQ$BPH$VNH'SKU&gAS&9&D#XS`$ZLf$QVP&LWP#UUM#cAW$1HE#[?_$EUk%N@U#^GQ%bHX)SZR$@<D#LTF#QQH#`K[%XSY&e3W$Q4K&mHU%)#F#o7e$5NH#Q#Z)bG[$N6C$mH^&n?Q%QGP#iIS$UIP%b:P$,5P#.]Y$'^X#LQS$9KK%IBb%YB^$J@W$LNK$9QH#QDV&S_R$N7J#b:U(B:O#`BY#gQY$;3J#@UE$>^K#CYN#iRR$U5I#X<P$7D@#OSV&N:Q#bGR%VYL#gMU&?SR#^Mc&@-?$`Nd$XZW#ifX$,AL#ARN#UKS$1KA#QY[$>EG#EHS$@9N#Y=b'VU^$Z:U$gUU#j7N&UZZ$@LN#AML$e]^(>ZM#CSL#O0S)B;G#N0N#QaO",
    },
    {
      instrument: {
        attack: 0.012,
        release: 0.015,
        tail: 0.15,
        damping: 0.098,
        octaves: [
          { decay: 38, partials: [1, 0.092, 0.19, 0.11, 0.078, 0.0043, 0.11, 0.033, 0.039, 0.044, 0.076, 0.0035, 0.031, 0.0046] },
          { decay: 13, partials: [1, 0.11, 0.079, 0.061, 0.025, 0.0019, 0.02, 0.016, 0.014, 0.025, 0.02, 0.0016, 0.0099, 0.0021] },
          { decay: 4, partials: [1, 0.13, 0.12, 0.079, 0.12, 0.0039, 0.03, 0.039, 0.019, 0.16, 0.088, 0.0032, 0.0095, 0.0043] },
          { decay: 0.7, partials: [1, 0.19, 0.15, 0.067, 0.024, 0.0024, 0.031, 0.024, 0.0078, 0.032, 0.015, 0.002, 0.0057, 0.0027] },
          { decay: 1.4, partials: [1, 0.067, 0.064, 0.034, 0.035, 0.0013, 0.0097, 0.019, 0.0033, 0.005, 0.0042, 0.001, 0.0027, 0.0014] },
          { decay: 2.8, partials: [1, 0.022, 0.019, 0.0047, 0.0046, 0.00036, 0.0022, 0.0033, 0.0009, 0.0013, 0.0011, 0.00028, 0.00075, 0.00039] },
          { decay: 4.7, partials: [1, 0.18, 0.045, 0.0099, 0.01, 0.00096, 0.0057, 0.0082, 0.0023, 0.0033, 0.0027, 0.00073, 0.002, 0.001] },
          { decay: 1.6, partials: [1, 0.11, 0.028, 0.0071, 0.0076, 0.00069, 0.0041, 0.0059, 0.0017, 0.0024, 0.002, 0.00052, 0.0014, 0.00073] },
        ],
        knock: [[0.011, 0.28], [0.1, 0.19], [0.16, 0.14], [0.13, 0.15], [0.057, 0.08], [0.038, 0.048], [0.028, 0.076], [0.025, 0.01]],
      },
      notes:
        "%EKf#IKc#LK`,9#`w=El#B:]#bBi$02a#QLh#SGb#e?j$>8X#E=J#IHV#LJU#UKf#]@]$XD^#`1L,EBd$^?V/b:^#n6aG^?c%XSa&n2Y*I9`$DET#GCS#LFQ#ZCc#`@_#b/Q$@?^#WA`$SQa&^Db(^>P)XRR$QO`)00^#<?b#B4T#IHV#LGP#`#A#b9[$SJh#UKg#]A`'^Ea*^<U)Q<S5^J_$jGa(H3h$Q7W%X@`2^T[(XOf$QTf'^Pf$N#J#VIb#`A^$JHR#cBk#e=g$EJj#LES%QTb+n@^#o?`$m?[&eFT)^?V&//a#1/`#:4b#B#?#SFa#`?]$LGR#UHe#XE]-e8S&^Ga(eAU3SCi#^Ic#eHZ$QBQ$@2f9^D[#eSg%S0P(Q2S(j>]$I4c#LFO$91f#DJ^#GFV#WCa#ZA`#`@_&SF]$e:S(l:`$O6g#^LX#m<_$N4e$Q;U'c#Q)A8T#C6R$96M$LXP#Q`N#SVb#XPU#`;[%UAe*^Fj$@SK%SSO%@Rm,96Q$ZRc$`Kg$@FS,C%K#bE_.:Ad#>ZQ#N<g#`B`#e[j$/4c#B5Z#VNb#cUe$L8D#QXH#X[b#^Qe,VSe$9Cg#A8]#bQ`$+4h#>NR#C;Y$UZ_#XSW#lBh+Q#P&E#P)E_Y(C6P#XGV#jEe#lDi$96O#Q^^%EWR,@YW#SVd$A5S#B1M#EPQ#LXD%UR[#]>g-eXk#gBj#iEe$@RH#SSM.B<c#pPe$GNY$`Pe-C%I#bG]'UGY%G.O'nMh$LGZ$;-M#>MC#JMS#QSI#cM`$^Lf#`:]&Xfa%eM`'H8e#VG^$G4d$lBh$X[^#jCb)L[H(GMW$SNL#`Ph$iJc%DEG$]Of$PKO#pJd$`Me+DHQ$XSQ%@@H)QbI#jLg$^Ld%U@e*@SP%g>g$STM#e^j.9:Y#@NL#B<`#pNd$GN^$`Pd,UEb#^<S$D5]$QZH#b?>&FEe$iAa%U>E#WBV&cSb%B5`#JMT#eWk$>VL#L4?#VU^#^[f-9Aa$@3Z#C=c#QSR#U__#XRT#bO]#lCd$:3F#B4T.E#O'bJf$S>c$U;Q(A2S#C7R#`A`$Q_]'j>[$Z7b$^AQ&e>M%@]Y$A5S#B6T#C4R#LWF#Q2C$SUb#`9^$UOX,@SM%SSN(^RW)V4O#pIe$ZNi$J,F%`Ni+>4U#B3R#XQd#bF_$Q3A.>>?#XMa#c<b$JMe,ATb$ZJ[$BFL$JE[#LIP#NI^$ECN$^BO#c>d'UCX$7=Q%mBh$DJV$IJg$W:W#Y;`$PN]$(UY*9R_%W;X#]>`$SXV$N=a#eN^$Q`U%^FU%QTT(-NM$G;`#QJI#XfS#`=_#j>_-U>^%eMi$@RK#SRQ,N5a%`;H%bEL+FLg$:9d#</[#=-X#B)R#IEE#XRU.LKV#VWf$1LC#EMS#JLS#^NW#cWg#ePm$QUN#ZED#`?]-C;P$bVT$NDT$jIh$U`c&8:R#>PV(QUJ$F<f$e:W#jKf%cCQ%E[a):=Y#@3X#C6U$98W#SKN#X^_#^Jd#gA`$bMK#l>^-<Ii#ESV$`<`#iMj#n;Z$LUH#UC?%@UR)7J]%5H_$9IT#^?O$a;f$SRQ%N?h#`Ne&8Ha)9Oa(nLV)N#N#XRV#bHb$`?Z$j=E-JLV#QQP#VK_#^Pa#cNf#gKZ$>BC#U?[$ZDJ$`;c),Z_$6Ze&^DC$Xbm$QOe%>?P)DRb$LXK$@[S#S[O#WM[#ZH`#];M#`P`&PKW$GHZ$(TZ(/5O#H6`%N;_#i?T+1Ne$jNe%QdT#b?h$XbV$^FI-b:f$a:e#eJj$SSX%9G`+F6`$@+I#LQa.;3b#B/`#bHe$I>E#XEK-LKX#VKa$JLS#^NX$1LF#QXN#ZEE#cYi%`;^,NEV#bJT&>QY#U^j&1;F)QTL#e>[&cDT+@4]#C7X#m=X$98Y#:<Y#SKN#XP_#o<]$^Jj#bMK#g@b-ETW$LaL#`>_$U^c#eGc$@US,@SU$9?W$^?M$SSR-9Qa$ZWg#pLk.P#P#bIS$^:D.JOP#QNO#Xbb$B>K#EMR#UVj#jcl$cCD'eGN%+Z_%-Pe$7[c#;7W#<Oj&LZO$ND[%>CU%UN_(S[U#iNh$WL^$4>J#a=C%PKX*9Qb#g=g%SZV#ZCW$^5=%jFb,QRP#`=a$^A@(X`Z'5>M&SRY-@NQ/B#Q#bCf#eCb$IFN#XCI#]CZ$QAe+V>X$LJY$1LG#ZTV#gI[#nFd$9KP#QRP#^WW#cZf$`>b,jP`$NDW#bIW%QRd$Ufe$2<?+QTM#n/P$eH^$cLM$oA]*f:^$nJY$95Q#:=^#C4V#X^Y$SJN#bTY#g=b#l<_$EVZ,eQV$G#I#iIg$@VQ#LTK#U:>#`9[$XNR)cQi&4;W%98P$@DI#SRT#^<b%`Ng%8FY$g9X+@:M+bDX$LLW$UED#`Kd$9@f#IHd'g@Z(VS`$1MQ#C8W#EOY#JLX#LS]#QfQ#^Qa#cJ_$9>K#j=b$e+A-^D^$QCA-6GU#@[Q%;HX#LTU#S[O#ZH`$WN_%4IF$^G_)15J%b6i$N;f$4>L&`Ea)LJP#QQH#XRZ$^JZ#b6N.b;h%SS^-L=I#pIj$GWg.B.]$IFN#]B]#b1H$UEU&cZc%VR`$j#N'-4K#JLV#e_g$1L`#9KQ#LJZ#QXS#^ba#`?a$XUU-NEX#b^Y$ECX$>Q[$ZDh&1;D)QRI#j?_#nJ]$e<^$cSW#o9d(b@U'XUg#l=^$:<^#@2[#A3Z#`<N#m8X$SJN%jH_&^;L)B2T#G;b#L^O$@VU#UTe#`<]%QHV#X#g#eB?)6Lh#g8R%5Bd#nBe&SRU'I#R)ZYa$B9f#n#F(jIV(e]c$N>Q#b<U#n;Z$IGc#`;G$@DZ&GFX$^BH(gIb$1BA#ELO#JOS#QNQ#X^a$ZCG$cRg'n>_%ZDS%-Ob#jWg%^JS$6Tf#ND_%>Nb#LKS%1>F#UR](9>N%SNU#]Mf$@F@#WMb&PL]+`J`$@DH$i>`)^TQ&jLZ$cZd#nFi$JC[#Q[R#VS^$>`U#^WU#eUg$OR]#XUf%2_T%^EL-&]W1>UW%cRf%BTg%GEh.@9P)eTl/,6j#QKU%2FS'^]f&cLc'9[]'8[k(9YZ,bLi$IUg#^U]$SR_*QLQ+;3[#D8[#XJa&@PV'9OX(Q@Y%L;a'`ah$-EY%EC],cbj$HI[#OZO#`VY$S_Z#V`c#XTZ#eNf$CMV$<Ub#iUk1C#I'B:Z&7[`$[D_'@LU(eSj$0If#<E])0@X(hKi$JGc#QfX$ZZj#^Mf#pEf$+OO#,K`#GQf#cMf3A@_*7NN#SJR(Q;O'GF`$A8S$+Fb$[Gn(V;M(JIn$9R^#:A_$X_b#gVk$NU[#UU](&TL#cSg(V?K&^Yf%AH`$Qf^)QMM$>NR#JC['cTe$ZJ`(UJb$LJM#[B`%9HV(b>N$J7](OSY$QKR#eSe#iXj$TVf#XXU#`UO$<Ua%5B]0:@`#Z.C(ONR%VLd$5BO#PN_%`UV$QfR$SJH#U=Y#g5])^0B$i^k$Xea#`Xc$l>e&SNY#UR^#g#J$<<Y&@U?%9RV#eOm$-ET$Uag%=Pe,L9J&O@Y&Q$K'QcJ&^Ye)SHX%@KM$G7a#e<g$C#F$EWV#X`]+-3W%6Gc$7Fc#^TZ#cVa$>TM#JIK$1JU#ESR#N^`%bCh**5[#:Ce)>V]#`=^$UT`#i@f)bBW$kBb$EKU(QeW&CPa$>DI#eCV-iJh%6CJ$^:b$IAL#kA^$bTa&=AR$f?g&eAY%*3_#n;V&X]c%,7X#.8Z#07S#BMV#g9^$(5Q&UVS$==]&9Ia$2Ue#IAN#eak$nUl$RG_#ZHg'=Fa&nD[$0?S#S7Y#eC[&X_b%ITg#N>X)bT`%LJT'p@i$SZZ%@HQ%EJT#iBY%'Le#C5]#`>[$QKQ(*Nn#b=U)n@Z(UQ[#`_e$@WM(iYb$o=i$Bfc$XLU#`SU&b;S$k9_#pWh&Z]c$8N]#pMc$GQ[#PPV)OB`&bTg&FAb#e^g$SOO%;Vb#NOg%APY(XE]&nDX$QEK$eBX'*T_#-GS$'GP'PDU$V4Z%,>J&=^d$nOh%QdK$^Ye&c_h#pBf$JJV#gIj'B9V%OTY''DQ$^>V#m=i$g<Z&iJd$-AY#`Rg%SP_$7N[(bCT$NBN#kA[&.JV&JTV&ZSa#eE[$@RX#nM[.bVS$LCX#Ua`$1JU#ZRY)X^c#jZo$Vf]%.LR&'CT&BHY%^Nc#i8Q$@DT%jFW%[Bh$eMd)'BL#XVe)c@S#iS^$[?`#mUf$EUN#NBU&J>U$Z?]&9GK%?N_$S^X$@LH#`JO,lJe$V]_)3HS#C8]$QRX#k;`$GAT(QBI$eAV$n>]&LYW$'TW#*Pa#,JV#UHX%IGc$8PS&`ce#kEh$i+G$@Wh&O^a$G]c$E9W&pKc%`?L$>PO&GL_%kCh&^Xd$?MY(AMQ$,Hc&EBU#JD`$Y8`$cWh&n<X$Q<G#e=[$SAP''7T#)Nc*J#E'=cg#kMf$7N`%QfP$@>Y#GVa(A1O#ZLU$E@P#JR[#OV]#^P_+53M#eXh$'D[#B5W$SUa#g;]'(9P#,7S$06H#iDf$cNg*bb^%>KI#EDQ$JQa)LQe$eR`$ZDS'AO]#BTW*RV^(U?Q$GAe'F8Z#G9W$/6[#C7S$'al#+3Y#nWg$9@i$QZJ$Xa`%*7V#-7W#06T$S7H#p7[)^FV%IAN$9Rd+,@Y#-AT$S4V(5Ac#N<X%UNR(ERX$LJV$@^X#P[W$`cc&S`X$@HK&iQ[$)Oc$C7^#eRd$EEX#`D_'IJd$m>i%bGQ*Gdl#iYi%MIZ$@WP*`TV%XMU'@&A&Z^c$8Q_%GGV%PU[#l@]%O@Y)F@e$jBf$SPP'AOX&XE^#iL`'nC]%eBW&0HP$+GY#-G]-0Th#GQ]$W<Z%?cb#jKl%QfJ$eZf&gHc$c_f&BI[$k7b%>HI''DR';[j$-B[$*5K$CPY#SO]#bba$8Pc(L<D#^<S#i;U#o;h&.L`$'Ma#b[e$)Mi&ARg%CO]$@T[#nP`%JPY$NWX)27`#5Ie&bQT$M7W#UYa$1EL#gMi&eTc%XXc%V`Y'*O^#++J$L8V&A;S#i9Z$7H`#ZId$^Wc$jHY$SGL%`FV*(AK#Lfe$EWS)1Hm$EUQ%B:W#iM_%9KU#Z=[%J4K'g>W$IF[#`KP%XS_%n;])6W_#@EG(Se^%g;a$k9Y$G@R#QPL%l8_&e@R$1L_#QGJ%/[f%@VM$'^^'`QT#c_i#kGi%@Yc$^#>$e[d$c^b%E9Y#S_V$ZMf%Q#<$4Zh#5V_#GOb$;HX$pGX$LT_$SF;#l_g%ZAW&,<H&SQZ%^Mc$Q[W%@-A'QYY$:#@#JC`+-:S$n[f$'`f#B@J#UZd%e]a#i[h'p<g$O0K$,Ih&GDb%;Dd#QaR#n_j",
    },
  ],
  drums: [
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.46, decay: 0.08, attack: 0.025 }, { hz: 99, fromHz: 190, gain: 0.57, decay: 0.041, attack: 0.0049 }],
        noise: [
          { low: 140, high: 280, gain: 0.13, decay: 0.0025, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.012, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.014, decay: 0.0025, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.04, decay: 0.0025, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.047, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "~~~~~~~~/7G)G&;+S);';)G)G(;*S*;);+G*G);+S+;*;,G)G*;,S,;+;,).A'~)&5&r&~)&5&f/)()$;#;#;$;#;#;$;$;#;#;$;$;$;$;$;$;$;$;$;%;$;$;%;$;$;$;$;$;%;%;%;&",
    },
    {
      strike: {
        modes: [],
        noise: [
          { low: 280, high: 560, gain: 0.009, decay: 0.14, attack: 0.0049 },
          { low: 560, high: 1100, gain: 0.04, decay: 0.054, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.054, decay: 0.067, attack: 0.015 },
          { low: 2200, high: 4400, gain: 0.056, decay: 0.086, attack: 0.02 },
          { low: 4400, high: 8000, gain: 0.021, decay: 0.012, attack: 0.02 },
        ],
      },
      hits:
        "~~~~~~~A#~#.)%~~~~~~~~/&;0/(G)S'S(S*S)S+S*G*/(;(~~#1~~~~~~G/",
    },
    {
      strike: {
        modes: [],
        noise: [
          { low: 140, high: 280, gain: 0.0027, decay: 0.041, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.0058, decay: 0.0025, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.023, decay: 0.073, attack: 0.015 },
          { low: 4400, high: 8000, gain: 0.11, decay: 0.067, attack: 0.0099 },
          { low: 8000, high: 14000, gain: 0.11, decay: 0.073, attack: 0.0005 },
        ],
      },
      hits:
        ":-$,;(/5.3$);%:0$*;'/4.3$,.:$-).)':1$..00'/7.4$&;&:3$+;(/6.8$+;#:2$+;+/:.6$+/;.8$-:5$+;)/9.:$3/))9)):5$+;/;)/://::$/S./.)8)3:9$.;2;*;5:;$,;4;./+)8):;/;7;,;5;+<9:,/2)7A.;6;+;3;,;:;//.)5)5;.S*;15;)*;.;$/1/&;0S7;:;:~~/;l+/1)859)8/5),;,/3/7~#7)3)857)6/6).;.;9x6)3)4):;7/6),/:;1/8~#8)3)9;:/6).;./9/:",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.028, decay: 0.01, attack: 0.001 }, { hz: 99, fromHz: 190, gain: 0.081, decay: 0.061, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.59, decay: 0.027, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.055, decay: 0.02, attack: 0.0005 },
        ],
      },
      hits:
        ";0505#//S0555(/0/2)9A0515$/0S/565(/0S2525$/.S25856/2/7)CA4545&/1S55=5?/6/6/4;2/.)=50/1G1/0/0)>52/1/9)>)2;3/0)?51/2G2/2/1)A52/2/3/3;6/1)A53/3G3/4/2;4/3/<)A)2;6/2)C54/4G4/5/3;4)7)6/7~~/?~~/2;BS;~~/B~~~~;@",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.014, decay: 0.012, attack: 0.001 }, { hz: 99, fromHz: 190, gain: 0.035, decay: 0.01, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.042, decay: 0.012, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.15, decay: 0.0025, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.027, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.013, decay: 0.048, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.032, decay: 0.02, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.066, decay: 0.034, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.056, decay: 0.034, attack: 0.0005 },
        ],
      },
      hits:
        ";2S,S3S,/.)6A/S/S/S);/;0S)S-S(/-);A,S)S,S1S*S*S)S(//):A*S*S(S*/1G)S*S)S+/1G+S+S,S8/5~~#))5~~)#)()7S4)+57)8l7f9A-59~r5)0;6~r-56",
    },
  ],
};
