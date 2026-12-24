import type { Score } from "../record.ts";

export const CHILL_LOFI: Score = {
  bpm: 79,
  beatsPerBar: 4,
  bars: 24,
  width: 0.35,
  gain: 0.6,
  parts: [
    {
      instrument: {
        attack: 0.011,
        release: 0.0085,
        tail: 0.43,
        damping: 0.0005,
        octaves: [
          { decay: 12, partials: [1, 0.49, 0.11, 0.059, 0.33, 0.012, 0.019, 0.013, 0.0032, 0.0074] },
          { decay: 3.5, partials: [1, 0.58, 0.24, 0.18, 0.14, 0.014, 0.022, 0.014, 0.0064, 0.0082] },
          { decay: 0.6, partials: [1, 0.046, 0.19, 0.11, 0.15, 0.011, 0.073, 0.01, 0.023, 0.011] },
          { decay: 0.73, partials: [1, 0.012, 0.051, 0.03, 0.057, 0.0027, 0.0061, 0.0026, 0.0025, 0.0035] },
          { decay: 0.73, partials: [1, 0.012, 0.051, 0.03, 0.057, 0.0027, 0.0061, 0.0026, 0.0025, 0.0035] },
          { decay: 0.73, partials: [1, 0.012, 0.051, 0.03, 0.057, 0.0027, 0.0061, 0.0026, 0.0025, 0.0035] },
          { decay: 0.73, partials: [1, 0.012, 0.051, 0.03, 0.057, 0.0027, 0.0061, 0.0026, 0.0025, 0.0035] },
          { decay: 0.73, partials: [1, 0.012, 0.051, 0.03, 0.057, 0.0027, 0.0061, 0.0026, 0.0025, 0.0035] },
        ],
        knock: [[0.074, 0.2], [0.11, 0.27], [0.057, 0.31], [0.034, 0.0041], [0.008, 0.0039], [0.0041, 0.0061], [0.001, 0.089], [0.0012, 0.004]],
      },
      notes:
        "~c.8V#17S#4`J#5[[#96b%'[Z#([>182f.(U_%4UA8(MIM/`^#0cg$(<?)/_@(/^X~#(_B184i-(WNI(OR3(EO)4EV(/]F)(5S$/[F5/WTB84a&/KI43:]%*0[8/;`#4`N#7=b$-9X%([K%;cG%(ZE<(TO>4HT'(EbA(Zk$0?d'*KC$/3[%6V^(*TS0*OD6*CQ-*ED&6C[-/RC*6;c+/LN8(^I#)chM(UNQ/?I**[D$6[X'*ZSO*MLP'Nd$.5S%(LC$4KM$;cJ-86k'(>Q<0Le$(QC#/=e&4OF5(DS.81c3'?U#(=C&89b%/`R$;`B#?cGK/HB34<i$(6W#68^5)Uh%3.[$*IC4(ME$4ZK&(JLH(RK((OG0/3W$4HE$(GN10.X#80`17>a#:cn$(:D#4&@)/[P$;W=#?`I./EH#36b@';e$(-S#/QA2(:h%'5]$;`J$/SV138b$*O]$)Kb#6Uh&*HD34_K$(LC%;cL34<K;(QD9(CS>)3f%*8Y#83[$/ZQ#;_@%?_I/35a#73a?/IA'/VW0(7Y%/HA#;RM0?TR&)QY&*ID5(LD$4YFK4QG$(QD64Q]083h+47`+'Bm#(6C&/]S&;[G$/LF#?[L)/HN32+U5/QA';U^.(=d&3L^$/GN5*ID2/3[#97j%4_D$(AD5([DR(PT<(;E&7?`&/VK866dM;aJ&*>C//;C.*GS)(AF7(ch/.6gP(Fo3;ZK'*VE8*OS:6;Q#;[K$*9R,/6C/*9C.->S$.Kf04YLM03l`*YF)*WOG;]W%01e$*HP3//Z'*?D/*;C(/-`))AK$4MJ$/4X+(:E'/.X-(ZU)(RT",
    },
    {
      instrument: {
        attack: 0.0017,
        release: 0.52,
        tail: 0.49,
        damping: 0.0005,
        octaves: [
          { decay: 7.1, partials: [1, 0.12, 0.12, 0.12, 0.13, 0.085, 0.097, 0.027, 0.024, 0.015, 0.067, 0.0094, 0.017, 0.015] },
          { decay: 0.55, partials: [1, 0.13, 0.13, 0.14, 0.14, 0.082, 0.13, 0.028, 0.024, 0.015, 0.073, 0.0099, 0.016, 0.014] },
          { decay: 0.067, partials: [1, 0.19, 0.13, 0.15, 0.18, 0.11, 0.17, 0.028, 0.026, 0.015, 0.034, 0.01, 0.013, 0.012] },
          { decay: 5.1, partials: [1, 0.34, 0.2, 0.17, 0.13, 0.11, 0.082, 0.046, 0.041, 0.041, 0.026, 0.012, 0.015, 0.014] },
          { decay: 4.1, partials: [1, 0.27, 0.11, 0.057, 0.044, 0.024, 0.027, 0.012, 0.01, 0.0064, 0.0055, 0.0042, 0.0048, 0.0034] },
          { decay: 0.34, partials: [1, 0.072, 0.065, 0.014, 0.016, 0.007, 0.0059, 0.0036, 0.0034, 0.0027, 0.0021, 0.0016, 0.0018, 0.0013] },
          { decay: 0.094, partials: [1, 0.028, 0.018, 0.0065, 0.0073, 0.0033, 0.0027, 0.0017, 0.0016, 0.0013, 0.00096, 0.00075, 0.00086, 0.00061] },
          { decay: 0.94, partials: [1, 0.02, 0.013, 0.0052, 0.0058, 0.0026, 0.0022, 0.0014, 0.0013, 0.001, 0.00077, 0.00059, 0.00068, 0.00049] },
        ],
        knock: [[0.69, 0.2], [1.4, 0.18], [1.2, 0.25], [0.52, 0.28], [0.13, 0.27], [0.043, 0.21], [0.014, 0.15], [0.011, 0.21]],
      },
      notes:
        "~wK#nFN#q)_<k+P3o&l#n+GYl,DBp/6#c*U4f'6$h'6#i.Z=l&6Hh*ZCk-71f)6#l*_6k)>cm48/k%Z4n2G#m(K#m)Z?l-ZUp)K#n*W.kE;EjA5#j'WEm.K@o'Z#j-bKn&B#q*4Jj%84n(B#p1AYp&>8k*BVo+?:p*-9e%8Qe.(Tg(8Ak(;Pn%D#k/8Un-;Jm(G7p-S:k-K#l+P>q,BQp,UQd%bOe2ZGh+FLn(bRn'_<f&F#p**Mi.FLk16;h&I#f/_bn'/co$U#n&4ce'@^]0K#h'4#l.87m$dAm+BMl+ZAn2g#l,/#o/PIp.7ch0G#g'G#j(*<i-;Pk'N#p(;/n+*Ko/ZPp+3SoA'Nl#1cj$@bZ$5c`((0o)j#b%;Rk)pcf&Scf(N]j)P@m'@Gb(0Lh*8#l)8Rl&.Lc+@=g(LKh'Z_k(@Wg'V#n*'?f(.c[+7>k*/c]'/ci#gWl&5#c)NNj+RJj$6c`/UMf)`?k'RG`,K^m%U3h)([o)Kci1]_^.49e$B1^.d;^,8:l(7H_)BMj'XUj+8'o%7=n&B9b-DSh)gKn(4?k-'Sl&P-j*6Ck*36c)gOh%?Mf&6#a+WIl'4#e%3cg#6Kb(?Kf*PBp$@ch+8I^$'5l26ck&)Kg//Qi,D_U'(Cj)SP`%-<g$4^f).Rj#1T^(ZXc*/Ue&*Ok$7`e(B>c,Kcf(8#n$,Jm#7#_%G`g*/7e,8Xk$;^h'4If'0Ki&;<p('>h'0cZ.6#c&ZQa)nWe'3#d+WBg&Ccm*8_g#?Zg*?1j&SEj(4$h$(7j%;Rb.B^h&6cc%)Qi0N#g'JKk'@^[(Kcj&.Rm-_Rd,g<i+7Bb*;Ki%/Ik-Kan&87l$B<f*/Gl-XFh38>l'Bb`16Lg(_Qm#i'j#p[h,bNo-6Mn'6#f.4co$3co0Y#n(YCn')Ri0?_n3PJa&][e)/Yl$PF^)([g'_ah)PYd'Z^d'BIe*_]f)Kc`']Un,Kcf'GFc.Zcf-;c[2F_`'8#a06,m%7+f-Cai%7Mb/7Na+(Sb**#Y1Wcc)6c_(/#`*5=a&S]`,_``&Z_d)4^f(8#j%@Hf&;7i(BLl(dSq&0@j&7>e)Wch,Kch(ZNk$/<p%_Xn,PCi)]#e/Wce&BUf&YCg)RIe,_Sn&Kcf(bVc,*9j'9D_'D9k%6Qc-Gc`/(Zf)Wci**IZ#6cb);bY.PY^*GYb+Ncl&PWh6.#i(ZYc,dSi*Kcd)PDj+Ncl&`Cj-;c^.dPc%;`e*Wcg'6Sj'Wck&Zce+bUd(fGf%*H`,Zca&*Di(bMg-/#a(6#c1c#`$C.c(dX_&pWf-ZYk#]Xd%;<c/_Uj",
    },
    {
      instrument: {
        attack: 0.0063,
        release: 0.0084,
        tail: 0.083,
        damping: 0.63,
        octaves: [
          { decay: 36, partials: [1, 0.024, 0.028, 0.062, 0.047, 0.0017, 0.011, 0.0015, 0.00077, 0.00092, 0.00066, 0.00036, 0.00047, 0.0025] },
          { decay: 8.9, partials: [1, 0.06, 0.061, 0.26, 0.13, 0.0038, 0.026, 0.0033, 0.0017, 0.0021, 0.0015, 0.00081, 0.0011, 0.0046] },
          { decay: 1.7, partials: [1, 1, 0.059, 0.15, 0.19, 0.0043, 0.0073, 0.0037, 0.0021, 0.0025, 0.0016, 0.00097, 0.0013, 0.0029] },
          { decay: 2.1, partials: [1, 0.19, 0.094, 0.015, 0.014, 0.0019, 0.003, 0.0015, 0.0012, 0.0013, 0.0011, 0.00045, 0.00063, 0.0012] },
          { decay: 1.3, partials: [1, 0.068, 0.0085, 0.0024, 0.00081, 0.00058, 0.0013, 0.00053, 0.00038, 0.00045, 0.00042, 0.0002, 0.00022, 0.00034] },
          { decay: 2.2, partials: [1, 0.097, 0.038, 0.0047, 0.0022, 0.0013, 0.0021, 0.0011, 0.00084, 0.001, 0.00094, 0.00033, 0.00048, 0.00077] },
          { decay: 2.1, partials: [1, 0.066, 0.014, 0.0031, 0.0015, 0.00088, 0.0014, 0.00074, 0.00055, 0.00066, 0.00062, 0.00022, 0.00032, 0.0005] },
          { decay: 0.41, partials: [1, 0.033, 0.0091, 0.0022, 0.0011, 0.00061, 0.00094, 0.00052, 0.00038, 0.00046, 0.00043, 0.0002, 0.00022, 0.00035] },
        ],
        knock: [[0.061, 0.057], [0.19, 0.046], [0.25, 0.049], [0.075, 0.048], [0.023, 0.021], [0.0098, 0.033], [0.0035, 0.027], [0.0019, 0.025]],
      },
      notes:
        "~d@`G$;[T#D_B#Gc@&KcB)0>j3Fci$W[g5WUZ?G7N#KDN(DJj(WZ`%G#S&DBl'7?e#;cF$B`G%U]f#nNh$;U?$Gc[#KcC#N`>#RcC$_>^*;cO*W[`&;`](/VK$;[G#U^d&_Mn,UYI+;WK&E:h$/Vl#BVE#KcH#NcQ$71_#G`O%RVG';>N)/QQ$;RM./LM#G[F$KcB#NcU#RME'/IO#;KN/NBK&><_&;`H#@^C#D`E$BKj#GcI*W`a1W^[%(Wh%;VL$ZUj94RW.KcN%(OS#SaZ(WSd*;EV%ZNi%(ES/>?e%B`N$;cM'GcF$BVB#KcF#NcB#R`A5;cL)/NL(W^e'KcO%UYG*/@Q%67e#;QH$BXJ&GcP%R]b-/@N')@l#?>g$51c#8>d$AYn'GcK$;ZN$KcE$NcO#RPN&;KL2@`E%__d$D_E#Gc>#KcD#P^S#W[S#ZYe$L_H6;P]406j$BEj#WZ]);Jl*PPe+(ER.ZWn$;Fe$DSc#GCN$KIU);Cf#DIU*BQg);cN$B^Z#S]T%nNl$KcC#NcD$R`A#bOj$;_I#B]C$FMc';#J(BHJ%23m%ZG_%;OV$*O[$6TM%G_`%FLR'U]k+UYD$ZDg$BUS);^P#GcP%BSH&KcB#RVB(FLV);bJ*;`I&BPV%N`N#Z?j$87d#FT_#RSY(;IF(_bg+P_o%'`j%@^G#X_`$;X_#GcA#KcC#Z^a$D_F#WcS#_Zi%PYR%@RN&(RJ$;TX,;>X((ZL&@RT$;GW#S]R3;IZ$G`Q%@K[$W]_)(RK+@MU0G^L&Nch$4JY#ScW$GcU$PIa'@FW$Bch-GcH$BbD#Nc?#R_D#WN[#bck$;cK$KcC$ZI[%R[L(UCd(_Je$UNc%GWQ)6UL$*MQ%;Pk&ZJb+Wca'6OX6UIj&3Sf-2[f$FLV*BR]-FPb%_S`$4]R#PZR#]Uf#d?m$BIQ#W]M$D`D#GcO#KcE)ScU);RY$ZWg(PSM$]Va#_Mc%ScR$GcI%;QX#K]I$4ZR$N][(4>W'DYD$@GJ$4S]'B@Y%;Ha$ZYg1_Tc$GcA#KcA$BAV-LKW#PMW&GPM);Od#@W_#DPd.WV_(S[T#WM[#Y^b$B]O#F_D#U^c&/KB'7>k'B_J$U]a(_Mf#nLk$Za[&GcN$44c%;QI.RJR#W]c$3Bb#?MO#bBi)/QB%?Wc'UM]$NUV*9<e%Fc`#I7e#RGR$?DY#NRM#YOY#_`n$BWD*WZd(6cp#BOM#FME$7Qk%)UZ$UI[#WXb(KcY#Y=d,B?K(WXV#]_X#a[c#dJk$@YE#Gc=#KbC#P_D#_QY$D[R(KNL)Z[[$GLj'@3E#pOk'15_&4XP#SUJ$ZY`$@GL'DZM'/Nd$DSF$GUH);L[$DPL&XU`#_Wl%LVN$@Vb*7=f%Kc@#_Db$ZS[#d;i&;F]#@HY%/>l*DAJ&GcM)4?[+*A_#/]^#8Cg*_Mh$BbC#FFD#UZV$RYZ&6Ch&/IL';EL#F`D#ZH^$NcE$_Lf'nPo$d;m$?MY%3;m%K_H%;HJ%BLM&YTe([Yq$B]I'_=l$?KR%RLT(PBe#`Ck$DRc#LDW#ZYf(GcU%I<l%YFg$?O]#F]Y#RKO$URf/FMD%N]W%)KX)UFj)/Qf)@`U#a`h$BMe#WcI#ZZa#]_Y#_YR#dWa#hck$L^G#P`F$D_p#GcA#KcQ$;c],SPS#ZX^)pHj$K_T$@RL(GNE$ZXn%DZR%Nc_&/Uh&1FW#@YK#DYD#PYM$;L[&1K`$-Ki$B>T$@JK#SWJ$;GR1ZYZ#dTe$G`F#KcC#`S[$S`M$4OY#B=R.GED*;Db#G@G$4I],DK`#_cf%@?S$'>b#KOL'BbC$?_h#F`D#N_J#R]]#Y^a$KcM#UZh-/EJ$U^R#_af)W`V$BTF'N[C%;GL#B`X(Z_g(43c#?LX#KcE$RTX#bCk-Z]],GcR'FYQ#NRB#RMV#YP[/I5h#NMM%6cl#ULb%)Qo#YJj.;AQ$RAV(/9V%Z[f#]`^#gMo$D[C#L_D#ScV#W]N#_]e$@^T#KcE.94h#GcB'4@L&@>H#ZW^*K#A$@IK)PUX#`Ji&GSF#WTR&DXH';K^#BCd%/Ik+S`T(87c$_Ug$GcH#KcF#SWR$DVc$;E^-KUJ%GYI%XFl&DJS%Z[a+4@[&.`j#8>h&ZZc$BbL#FcJ#WL^#Y]e$NTN#UXY#_Oc$RcW4?FZ#_Qo&B_[%FMG&?=X#NMR$bNo'Wcc$?=V(F#I'BRN$FQe$KcS%?Ba+3cn&(=i#URh(FSS$;QZ'/Hc'NNd$YCd$D3Z#FBN.Kc[+09h$Fcf&L`Y#P^P#XcW$@^B#D[E#Gc?#S[K#Zc_#]Z]#gLl$KXC#U?h#_Z](KI@+`Vm'GTh%;`['([V$4RN$@RO'Wc[$K>K$.Ak#4YY%PYS'Z^b$`[k$dYe%GcK']Y`&WcV#_]i&4T]$Z_b$PHM$KcK$75b'BA^%4QM&GcR$Scb)dbn%PKQ$DGZ$(JV']HZ$4GU)gai'Nc[#dbe$PHj$BcK$b`S#hYi$.^e#GcA#KcL#WcI#_^S#da[$NcF#R^A#ZcQ$FLE'FJH$/JF'Z`g+B^Q#FSQ(;KR%/SF&F@J#hZp*UXD&FKF%gXl$ZZU%KcK%NcB%/HK#BWE%KXD#RVD*FNf'BSP#dVg$KWH.BSE$;_N$gTa$GcD#KcG#dTb$RLM#_Yg218a&@`F$PUV#dUd$4JK#X`^#]La#_V_$;cI#D_D$Kc@$WcU+;RL$@JO$BFk'GHD$_`j$4]O(GKF$DJN&(ZE)@HW)KKi$4CY#G:L$BLg#ZYc#]If%@JU%;BS$dSp%PP`%4DZ%7>c$DBY#PIV$;HZ'Wce$B@[$(RV$4QW#Scb$@GY+GcI'4:U$_Xo'4HS'Kc[$ScR$WXi'(@T%;Za#b[i$W[Y$B`H#I5^$Na>#fPb$R]C$6VN#KcD#_YX$FNO#GcG'B^H$Wcb)YCc&FVN&ZId$;NY$*Oo'K#F&_Sa$f[i)iYe$UTF#bV]#ncq%FEO#Wa_)KcC&GcA%.6J$NVK#RSD'89c(BTF*0=c&BTD%Kc?#NO=&FTW#ROT#gSj$bHa&/=H#_c[$UJU%FD[%WcV';#P'P^a$@_F%ScL$(CF#DXE#G<A$@ZN#Kco#dYo%]Zd$;BU$@Kj'4HP#Z[b';<R#B@]$Daa'12d$4Ya%;K`%(KF&4KN$Nc`#]V[,GcN'GcF&7Ji#B=^$(WE#GcI%4PO#;cb&PUM+DTR$47P&B=T$4JP$dSk$;Q^&WWa%4Dh(;L]$KcN$4KQ#]L^&(JX%4HO+;aY%GcG#ScP$BbI$N_I%6ZP#WV[$_^g$;cN#KcD#R`B$N^D#bXe$FKO'Z[]$*Wn$FZL$B^L$gcj(_Zb%FSJ#cUl*6SS&daf*UYG+BUG#YB_$;]G&GcM$KPI#NaT#RVG(fTk&Zco&*DZ$cOm&0?k'FSa%BQB#bOd&NM<#WYa$FMN#KVB#RSh#_S](BIM+f:i%ZXa&63J#@]I#P``$;VM#]Zf%_Ra#gJg%;PP#SKM$4Z[#DWJ$GVM#K<>#PYT$dXo$WZ](4+L'B1M&ZYm%D@R&GRJ&(RN%D:W$KOL",
    },
  ],
  drums: [
    {
      strike: {
        modes: [{ hz: 99, fromHz: 190, gain: 0.013, decay: 0.24, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.16, decay: 0.11, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.0088, decay: 0.12, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.0052, decay: 0.054, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.0029, decay: 0.012, attack: 0.0005 },
        ],
      },
      hits:
        "~M0`#S$)3~S'S'/.~M)S)~Y*S*S?):r?~~/>~~~~~l=A2`:~~~Y?",
    },
    {
      strike: {
        modes: [{ hz: 99, fromHz: 190, gain: 0.004, decay: 0.11, attack: 0.025 }],
        noise: [
          { low: 140, high: 280, gain: 0.0074, decay: 0.0025, attack: 0.0099 },
          { low: 280, high: 560, gain: 0.012, decay: 0.041, attack: 0.0099 },
          { low: 560, high: 1100, gain: 0.0066, decay: 0.034, attack: 0.0049 },
          { low: 1100, high: 2200, gain: 0.012, decay: 0.027, attack: 0.0049 },
          { low: 2200, high: 4400, gain: 0.023, decay: 0.048, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.043, decay: 0.048, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.048, decay: 0.041, attack: 0.0005 },
        ],
      },
      hits:
        "x&;.~~~~~~~~~).;/~~~~~~~~;#;(S+5.A*S.S+S-50A+S.S-S.50A,S/S.",
    },
    {
      strike: {
        modes: [{ hz: 99, fromHz: 190, gain: 0.14, decay: 0.01, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.39, decay: 0.0025, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.4, decay: 0.0025, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.18, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.079, decay: 0.0025, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.046, decay: 0.0025, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.015, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "`#5$)-)D//5:/6M?)65D5=/9)A5B5B):5@A<5C)B;9G=/8)B/>A:5@A@5@A>S>;D;>S>S8GC/<5@A7~)@S>;B;:5AAA)C/@)=;;5@A>)=/>)>;6G?/;):/=A=S@)B5A;?f@);;>S@5?)?;55D5C)?)8)5M5S5S2GC/55A)A;2S6)A5B;25?A5)BM2S5S3S:5@A6",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.68, decay: 0.027, attack: 0.015 }, { hz: 99, fromHz: 190, gain: 0.95, decay: 0.012, attack: 0.0049 }],
        noise: [
          { low: 140, high: 280, gain: 0.13, decay: 0.02, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.048, decay: 0.0025, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.04, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.013, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "rD;)5#/5)%/8),5,;-5+5/5.51;.5/525/51;/505/5/51;.53535353;351555052;050535152;15151505156)(Y05-)05/5-51/8).51;.5.505/5.)15,5-5-/>)-5/;+)?/-5.5/5.)35.5.51/4).51;.5.5/5.5.)35.5/5./9),51;*)</-5-)7):)+5/;05.51/7)-52;/50525.51;05051/6),5/;.5/505/51;25154/8)-53;/51535.52",
    },
    {
      strike: {
        modes: [{ hz: 99, fromHz: 190, gain: 0.02, decay: 0.02, attack: 0.0049 }],
        noise: [
          { low: 140, high: 280, gain: 0.058, decay: 0.02, attack: 0.0099 },
          { low: 280, high: 560, gain: 0.08, decay: 0.02, attack: 0.0049 },
          { low: 560, high: 1100, gain: 0.04, decay: 0.027, attack: 0.0099 },
          { low: 1100, high: 2200, gain: 0.065, decay: 0.041, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.051, decay: 0.048, attack: 0.0049 },
          { low: 4400, high: 8000, gain: 0.024, decay: 0.048, attack: 0.015 },
          { low: 8000, high: 14000, gain: 0.0021, decay: 0.054, attack: 0.025 },
        ],
      },
      hits:
        "x2S$;5;-S+54A.S157A*S-50A+S4S2S3S1S2S.S.53A,~)*S(56A+S&55A&S#5-A&S%5/A(S%56A,S%56A&S#5/A'S&)5/0A*S'S-S)54A(S'5.A&S)52A,S*S/S-56A+",
    },
  ],
};
