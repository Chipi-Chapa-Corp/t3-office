import type { Score } from "../record.ts";

export const RASPBERRY_JAM: Score = {
  bpm: 112.26,
  beatsPerBar: 4,
  bars: 32,
  width: 0.5,
  gain: 0.6,
  parts: [
    {
      instrument: {
        attack: 0.029,
        release: 0.0078,
        tail: 0.27,
        damping: 0.0005,
        octaves: [
          { decay: 13, partials: [1, 0.19, 0.15, 0.34, 0.14, 0.047, 0.096, 0.044, 0.029, 0.023, 0.011, 0.0096, 0.0085, 0.0072] },
          { decay: 4.9, partials: [1, 0.41, 0.23, 0.28, 0.053, 0.069, 0.032, 0.031, 0.014, 0.012, 0.006, 0.007, 0.0042, 0.0038] },
          { decay: 0.31, partials: [1, 0.11, 0.063, 0.016, 0.0073, 0.0053, 0.0031, 0.0025, 0.0015, 0.0012, 0.00074, 0.00079, 0.00052, 0.00047] },
          { decay: 0.015, partials: [1, 0.11, 0.054, 0.013, 0.0058, 0.0042, 0.0027, 0.0021, 0.0012, 0.0011, 0.00063, 0.00067, 0.00044, 0.00041] },
          { decay: 1.9, partials: [1, 0.11, 0.054, 0.013, 0.0058, 0.0043, 0.0027, 0.0021, 0.0012, 0.0011, 0.00063, 0.00067, 0.00045, 0.00041] },
          { decay: 1.9, partials: [1, 0.11, 0.054, 0.013, 0.0058, 0.0043, 0.0027, 0.0021, 0.0012, 0.0011, 0.00063, 0.00067, 0.00045, 0.00041] },
          { decay: 1.9, partials: [1, 0.11, 0.054, 0.013, 0.0058, 0.0043, 0.0027, 0.0021, 0.0012, 0.0011, 0.00063, 0.00067, 0.00045, 0.00041] },
          { decay: 1.9, partials: [1, 0.11, 0.054, 0.013, 0.0058, 0.0043, 0.0027, 0.0021, 0.0012, 0.0011, 0.00063, 0.00067, 0.00045, 0.00041] },
        ],
        knock: [[0.15, 0.054], [0.11, 0.058], [0.13, 0.072], [0.11, 0.043], [0.011, 0.025], [0.00051, 0.0037], [0.00066, 0.0034], [0.00027, 0.0033]],
      },
      notes:
        "~($?:#=NB*$:6*&B:#9DO&>>B'2/@>(;<$<:J4(<>#*<B$<;I4(NE#*MG$<MG$5LF,91J&)LR-+D9'7?KC(<C#)<;%*8F3(;=#*;A#<:J57MK$0LI#<M>,,5J'$C<)+I`'9EM$&D9#>DDF(;;#*=G$<;I4(;;#)<c$<:H4(ND#*NF$<MF$5LE/)LM-+D8#>DLG*<B$(;;#<:L^&E;H(<<5(<C$):84)M;$*FO4)Jb#*%C)+D9#>DI&7AE)J3E>(;<$*:?4(<?#*<D%<(:1.Od%<MA%$L<2$=>#0Lb'*IZ#3HU'&D:#9EK#>EIF(;;5(;<$*;@3(SW$)I;$*FR()+H-)A:++D;G(=?5(<A#*<@%7DH3$M;/>N90&C:F(<@#*<D5(<?#*<C6<ME()JI+)C?()Ia'>EL$,ER$+C;F(<?#*<B5(;=#*;B67LK*+;Q)$C<'0J`)3FT$&D;#>DGF(;>#*;B5(<?#*<A5)M=$<MM()JN-)@@')I]'+D9G(=A%*7:E7SY;&D;G(;>$*;A4(<C$*:?4)M=,17U*)@E')I_'+D;#,EX$>DN%7AHD(<>#*;C5(<D#)<<%*8G40LJ#7LL0$C<.&D;$>CB'2>NA(<H#);;$*;O4(<?#*<D5(NP#)M=$<LM()JC-)LY*00H$>DM$+C:F(;=$*;A#<:I4(<E$)::#*:M40R_#<DD%$C;(/Pe(.M=,+HW).@C*54V=->G#.>@#/>L#>@V'.4U1-=E#.;:$/<N4-NA#.RN#/S`*.>E(-M<+-HO*-@<+-,M=-;92/@a&9:I$>682&NV$9EL#>ME%2BG),OT'+M<(*Kg,+A;F*;=#,;@4*<>$,;B#>;J4(S]#*RN%<,=&)@:*+H<#,MS2+@:B>AW%*<<#,;@1>UV((;:50R]#<SA.>MH.&F<(9AI'37@;>3I'(;>#)<A5(;<#*;@5(Ne()K>,)Lb'*JO)+D<#>EM%CB>$7AI*24R=*;A$(:94(;=%*584<L<1&KR)+Ic&>EB$9DL$&B=#3CR@><F:*;@$(;;4*GK()K?-)BC++E<F)@_60@W$(<>#*<A.76T*$M=0>M4.&D;,25@:>0F');;5(;=#*<A5*RS))JA,)A@()IY'+D<#>DK%CB:E*;A$(:95(:;#*;@5<MF$$L</$LN'72D&*H`%3GW$&D<$9DM$>CDW(<?#*<E5(SX#)F;*)ID+)B=++E=H(=@(6AJ0(<@5$M=0>M60&B:E(<@$*;C4(<?#*<C5)M>%*GV')IL+)L]-+D;(,>QB(<?#*<B5(<>#*;C67LM#<L@0$C<'0Jg*&D;#9DN'2?L&3:P?(;>$*<A5(;>#*;B4)MC",
    },
    {
      instrument: {
        attack: 0.007,
        release: 0.008,
        tail: 0.1,
        damping: 0.0005,
        octaves: [
          { decay: 0.55, partials: [1, 0.51, 0.14, 0.26, 0.11, 0.11, 0.048, 0.038, 0.046, 0.03, 0.13, 0.082, 0.059, 0.067] },
          { decay: 0.39, partials: [1, 0.25, 0.35, 0.46, 0.13, 0.14, 0.14, 0.066, 0.063, 0.042, 0.12, 0.065, 0.057, 0.088] },
          { decay: 0.31, partials: [1, 0.25, 0.41, 0.48, 0.19, 0.14, 0.13, 0.066, 0.055, 0.038, 0.1, 0.016, 0.099, 0.11] },
          { decay: 0.22, partials: [0.74, 1, 0.8, 0.88, 0.56, 0.28, 0.44, 0.11, 0.032, 0.07, 0.22, 0.01, 0.33, 0.14] },
          { decay: 1.2, partials: [1, 0.019, 0.46, 0.018, 0.46, 0.022, 0.39, 0.019, 0.01, 0.021, 0.2, 0.003, 0.21, 0.018] },
          { decay: 0.33, partials: [1, 0.0072, 0.25, 0.0092, 0.15, 0.0088, 0.088, 0.0084, 0.0055, 0.012, 0.06, 0.0015, 0.069, 0.0077] },
          { decay: 0.14, partials: [1, 0.0094, 0.2, 0.015, 0.21, 0.011, 0.093, 0.0091, 0.0065, 0.014, 0.064, 0.0017, 0.064, 0.009] },
          { decay: 0.015, partials: [1, 0.0073, 0.12, 0.012, 0.15, 0.0083, 0.071, 0.007, 0.0049, 0.011, 0.049, 0.0013, 0.048, 0.0069] },
        ],
        knock: [[0.039, 0.08], [0.052, 0.074], [0.22, 0.063], [0.22, 0.062], [0.11, 0.065], [0.099, 0.064], [0.14, 0.062], [0.078, 0.052]],
      },
      notes:
        "'__h$f_Z*b6M%aZQ&f#B%ROe$HE`$QWe$][F$JW[$B=[#`KQ#b[A$84_#A9h$9;h&d]M#f29$HIa)B=W#DE[#b#;$9<a#`RQ$aUU&cTX#f%4)XOY%>NV$44W#^6C%j=a$c#2%93Z#E7]$C5`)37b#[KQ#^4B'c-:'e#A&^AP$@2d$44Y$c#5$a<R)XLe%[@U$^/B'a9V#c+='DM`$,NW#0Pe$7Pj&8@Q#FJf$C$N#pSY13>h~^I#b~*m#dyJDO#OTP#VFN#YXU$/ZS#@YS#AYP#D[Y#oI:$2XH&J#/$HR]'fPI$Y#?(RK^$VEO$JMS#[LX$-VY#a24$DTT#cKM#oP2$2SH#TSh&7LL#HJS%O#7$EQ[$0OG$QFf$1ON#f+<%+H^&V(L$9JN#>MO#BMS#P?[%FH`#LKd#XCa$HBY$0KR#7MW'?GT$,7M+JI_.g#f*e=k$H<Z/*=W#<<a#M:]/JXh#V:g0G8g)JC['Y3X.X9j$HD_$W4i#Y4d5cPc4H>]/A8_#M<X$Y=f#f;b/J=]9+Od$T=h$Ja^#c;Z(iId'-9X&H=Y63>g'V#_+^Ri(H:W.<=V#A>_#Y@b$*<P#M<VG*F[$JQ]'l=g)T>k#a?d#e;c(*Kc*1NN#>DS$YQS#[SX$JCR#OSd#VYR#aOT#c#/#hDY#oRC%TJ^$,@L%J#1$78A'f,<)BFY$,B_#CRZ#JGT#THS#hEH#j#;$OUY$9G[#mE5$cAM$aDK%2B[$J#6%Y>S&f'<'5^]$SEQ#UO_#`EQ$<EV#NBR#eB=$A7H#H;Z#Z#1$FDc$X>O$6AM%j<G%N#8#U5R'J<[#cGV(ECW#TDV$<;M#A<J#FD`#O<U#[?P$WBd#Y#-#_CU#aCZ*V#B+,;Z$EOW#FLc#_DU$<RK#TKa#VGP#[JR#aCR#cAO$7KC#f??#hJR#k#2%Y#9&T#@%+Qc$VFj#k);$DCS$PCf%BMf$GIf$FKi$4LR#X#:$@K[$cIi%?%A*1@[%2>_$X=Z'66^&V:g$j7`*hBh%T@^*VPT(<:_,VHg%g#b*<<[+T)`$h;b+p>d$S?V)TKT*Y#Q&TK](TGZ'70Z(7#d*S-a%g8d,Q@_#n>b)SPV)<9_-SEd-S6_(e#_.lER/jE[$aDR+*>_&cGN#lGX0P7b,^SX1<:a'm?c+l#_&JEg-aOf(M#f/GQa)U#gM^:b#`Jk%lYi4@W`#AYO$1WM#2TK#^<U#g#0#oVE%*UP#VBO$(UL%HS`#O#4&J4X$O#I*R#G$Y#0$JSb#VGR$BU[#CSW#cKR$1QL#2LK$TNb#oN;$7SL$F?[$J#5%0SL#O#9$f=H&@D`$jLW%>MW#DJU$V-H$9IP$B>V$FIg$X*A$pLO%@#A$-La#cFf%R?d#XFO(2B^/V7`+hAj$T?[)VPU)<:`+VHc)g#b0h6a-S>[(TPU)Y7i$Z3a'*J`(TFe%,E])7#i(g=i$S2d/e>d)SPZ)A3_$U#c-SFd<cFR;cFL/i#f0V][1VYb.l#j-H#a,VQk+fEdTc7U6JDZ(<;b5cFW#lG]0P5[#d7`&eK[2Q/d@A#e/aEa#jF_*M<Z:j>Z$a>]%6:_'`DR.Y5]#^DR#gEW#m:e+L#h*[Qf,eMe$[L`/H.`/XE]#bGd(2>Z5[Be&H5S-W4b'*Ki'^aa'^`b'J]h*aR[0JT`5A$g(bE`B`I`$^Bb',M^I[<c/Q#P-^K^)*>[H@Bb$8Mc%J]h.2Bk.^Ok)<<R(ZDa$>3X'A=`$<9R#E:C#H:A#T:i#k;[$*7F$97[2A9[$E<F#H;B#^7E#a<]4*JI#<M`$5LR#CMD#GME$fNa-K/XSA>Z$5;R#C9A#G:D$S9j#f:Z35<Q#A>^$C;C#G;F#[)E46N[$7L[#ANA#EMH#dOd$0LY++:XJ<<P)ZEi((<C$*:D#<<O#A=X#E;G#H;D4A<b$E;D#H;A#^8F$Q<h229c$(SG#*GM#<MY#j[g$5MW#CQD#GPF#fZ`.)Ce/1VR$JDO#oR7$ORW#aPV#cKT$f#2%,@M#T>P#VFS&7-;#O#9$2>J$YNW%f7A)BKZ#TGN$CR]$,;]#JHP#OTc#cDL#h(6$9GY$aDN#mFG$jNM%J#8#V=P'Y#;%f:I$2#?#Q=b'SES#`ES$<ET#H>]#^DW$A;N#NCS$ZBQ#e#0$FDg#gBT$6AL%X#9$U#9#j;K.ECW#FD[#T=T#_CU#aCS#c>U$<:N#A;M$7AH#Y#7#[AR#f#4)T#?,cS^$FNe#TLg#[KV#_DR#aMV$7SH#<RJ#f#2$h@L#kBI#oXO'7$6)P#?#X?c$BLY$JBb$FKc$0DN$@BT%.M^$8Hb$?Ig?<<S-A<^$(<G#9<[#E;H#H:C#k:]$*8L#Q9a3Q>h$A6Y#E<E#H<D#T#@#^=e#a=Z4*RO#<KU$5MR#CMC#GME#fO`_<<P#A=X$O<a#S<`#d:Q$C9B#G9E3<<O#[,J$C;A#G<E47IQ#dOd$ANC%EKI)@HiK<<U#_?k)>?U'2?V$(<B#9=]#<<O#A>Z#H<D$*;D#E:H#k<^$T;j3<<U#A<[$E:A#H;C#T9X4*PP#CQC#GPC$dPa.X#[/1MO#VQU$ORY$J@O#^#2$cMO$T@T'78B$2>J#a$8%Y=V$f-@)B[]#THS%,6W#JHS#OTe#h-?%9E[#aDM#cBN#j#8%VSb%J#7'Y%>#f,?(SFU#`FS%<DU#UOf$A:R#H<Z#NAT#ZBR#^DS#j#9#l#0$FEg$X>P#gJU$6AS%j;?%U#=,ECY#TDZ$*;A#<:M#A=P#FDd#O<Q#_DY$aAU#fAS$[#1'Y#<&o4J++OX$<TL#TDU#[JQ#_CU#cNZ#f#4$7LD#hKQ$OHd#VFT#YJY#kFC'7#7%VRf%DMV$P#;$BMX#LBb&H5T#XKP$pWC$@#<%8M_$-L^%?%F$R<j$3GY#9E^%1Hj(2=`#J8U+j8['c6e'T?X$H:Z#a>h(VPP)<;X#M<Y$Y<b,VGj&c>k$J:](<<W+Y9k$h5Z+S@X#c>`$JNf$^:g'T>N)e:a$H8R%TKR(c=g&26Z$C#S*J;X)S.^(J<d$c;j(a<_%H;[&gQ_%SOW(<<Y$M:V#U7k#Y;`.c=c$J<[(<=_,e-`+n&c$OEU++If%,9a%jDT$H:V.OET+^:c-JR`)e8_$H;Z$T:d(JQa(<<]$M:V#Y>_.JFY/Y)^/J^b&GRX'MMe",
    },
    {
      instrument: {
        attack: 0.018,
        release: 0.008,
        tail: 0.18,
        damping: 1.4,
        octaves: [
          { decay: 80, partials: [1, 0.14, 0.038, 0.11, 0.068, 0.089, 0.075, 0.032, 0.018, 0.0044, 0.015, 0.02, 0.032, 0.033] },
          { decay: 5.4, partials: [1, 0.44, 0.27, 0.19, 0.17, 0.095, 0.058, 0.038, 0.026, 0.0066, 0.02, 0.024, 0.027, 0.029] },
          { decay: 5.9, partials: [1, 0.025, 0.039, 0.014, 0.013, 0.0056, 0.0083, 0.0045, 0.0038, 0.00088, 0.0023, 0.0027, 0.0031, 0.003] },
          { decay: 2.3, partials: [1, 0.0049, 0.019, 0.0038, 0.007, 0.0018, 0.0063, 0.0025, 0.0028, 0.00048, 0.0011, 0.0013, 0.0019, 0.0014] },
          { decay: 3.5, partials: [1, 0.0025, 0.026, 0.005, 0.007, 0.0014, 0.0055, 0.0028, 0.005, 0.00052, 0.0012, 0.0014, 0.0021, 0.0013] },
          { decay: 3.8, partials: [1, 0.0053, 0.084, 0.013, 0.058, 0.0036, 0.037, 0.0085, 0.02, 0.0016, 0.0035, 0.0042, 0.006, 0.0039] },
          { decay: 6.4, partials: [1, 0.016, 0.63, 0.034, 0.43, 0.0099, 0.096, 0.024, 0.046, 0.0048, 0.01, 0.012, 0.017, 0.011] },
          { decay: 0.076, partials: [1, 0.0082, 0.22, 0.015, 0.14, 0.0047, 0.045, 0.011, 0.022, 0.0023, 0.0049, 0.0058, 0.0082, 0.0054] },
        ],
        knock: [[0.0099, 0.12], [0.036, 0.078], [0.14, 0.073], [0.036, 0.12], [0.013, 0.27], [0.0089, 0.28], [0.0063, 0.27], [0.001, 0.0056]],
      },
      notes:
        "'__`$cak3KNf%D?^&FKa'HI`']X[$@6_$[Tb'YVd,VUh#ZTa#oYg$@9b/45]%`Pa1F:b.:Rf)0PY#JL_$7Ph#BMB#GK]#LDc&FJ^#NF]$VDc)R9V$Q4Q%GDf$1DP#L&<'3>L?/@Z$A>V#E=]#H<_5A<J#E=X#H=Y#O<U#T:a#U8[$J;Z3U<h$AMU#EMV#HM[#OK`$MMd-T;[$OMe#W4e#Y8b$JL^#U)F-V<b#W:b$Q>W$L:[%GBR%,?U'J1E@E9S3E;X#H;X#K=c#O<T#T:`4$RM#CNb#P=c$@MW#ERa#FLd#JLZ/P9Y$JLe#T0Q%EL])3H`'L?S*39N(I#H:A>T#E>X#H>_5*=H#A=O#E=Z#H?a#K=d#O=X#T;b4U<c$ANR#EMU#HNZ#JKc#MNe#OK^/W7e#Y7_$T*I#U,K&*K[*V:a#W9b$Q>W%L9Z%GAO&J;R'm#G;/@Z#A>[#H>a$E<[#J>c#O=[/aGX$QSR#f>U$9W^#AYV$1X`$(XU#)@?#*@I#5Xe#<@S'2AL'Y#2*FNe#JMK#MSc#YR_$@OO#mG[$DTb#iOj%<SJ$3Tf$7LS$GP`.>ME#BMF#cQb$SNc#eCb#pHb$EL]#FHV#LKT$NK]$0KR*f<e%GC]#aE_$9CR$1GY%TMQ%OB9#V<[$39H.V7S&a>`%TR`-/?T#OAW$E;V#H;Z#K=h#U8Z#f=f$Y;S%J6W,^=d#c>b$JXb#V:W(H>_#O<P#U8[%99^'S:J(TNa#cG_$VCI#^Ek)(NJ#AMJ#U;a#a<c$<MR#ONR$5LK$EKP$[BZ%OB9#SV^#`D^(e<g$HDN#U;V$a8V-VOZ$Q:O#W:[%L9Z%GCN$g<g%cPe$^R^(IGf#X:c$E8G#Q5?&JFU#[L^$TET#aE^%H6A(V;K&[Jg&OE?#QGC'U9Z$H>]$<:O$J8^,O5T$V?X#c>a%^<h&ESc#QN`$H>]#K=c#T;b#U6W#YWf%OBG)COW%[%B%EQW#X9[#^A^$Q9F'@NZ#g:d$7LP#V<V#aKb$Jab#LRc#OH^#PHZ$0LL%eI_$MP6%LMM%XIN&MCM-VR`%HGf#Q:Y$GEd#R4P%EAT&B<I#g<j'VVO(JIQ(^Rd&e:a$JMO#T=]#a>e$cMh-1?W$9>b#E<Z#H>^#a>e#f>e)JAI$V=?#cMj*JBN&H[`#T:_#U7W$EEd$A;F$O5K)S4D$aAe&HTW#T<J#[Ta)AQN#Y<c#cV^$<LT#EMP#OSN#V_R#^F`$5LK'JEH#OD9%HUa*JTM$AV`&6Ni(@Pb#jTb$CDO#QRW$2QJ#fSY)2>Q+Q=R&AMY%oDS$DOc//BW$EEZ$^GZ#nG`$*;>#gMb'6AL/mD_$(<E$G@c#hBU$>B_#H<Y#fAT#kCT#oUi$MBf)V#i.0SQ#@MW$CQb#oJa.BMJ$EMa#pFa$FK^#ND[$HCV#lId)X#7%L>P$9DP#G<U'3Fg3hB^)jPY*0?[$A>O#E=Y#H>[#O;U$J<]4H=^#TE^$E<[#O;U$99`#J:Z2gAW#p>]$(NF#*RK#AMI#EMS#HMY#JJe#OKZ#UI]%5LI#TQQ%hMU5hG[%JE_#Q<T%L9]%G?Q&J;S)S-M.Q@V#e>W#n>j'pQa$gPT$SPW)A=L#E=W#H=Z$O:S$J8X3H;V#K=e#U8Z$E;Y#O;S$QHE$J6V1+GX#cET$<LH#@MU#CM_#T7^$0MK#EO[#F?a#JJV#OFH-P;^$T9`$JGb#MDF,9GV&L=R#OEF$G<[$I8^$EAW%B=O*P7M&QA[*F3c#gR`$JRI$^R].A<O#E;Y#H;X#O;U#U8[5<<O#EC_#HTZ#U8]#YWf$MVd#TJR$O.@(MRM#aOb$YP[%H@H(EV]&(NL#GSP#OJV#U9`#dJf$*RP#ALL#J>^#ZI[$5LO$EY[&MO_#`Jc%SD:*J2P(EOO'W5X#XMf#^T`$JY^$L#?%QKK)JWI%VQJ$cXf$ECL,J#K*[VX#`Jh#cT]$COL#J3=#OXN(H:Y#Y9e/YI_#hRa#jSh$aQ[$9V^#;D_#QRS&(UP)2;L#O#9,@OP#AT^#[Og#mG_&<NH'EK[#GPc$0SP*>MG#k@g&B>:#JL[$FIW#KKZ$NEZ#lId,L>U$GDd$1CO#3DR$9AN$E@b%B8@3hA[)jQZ*E=X#H=[#J>^#K>e#O<W+VHY-H>`#TDa#U:Y$<:P#E;Y$J8V#O3D2gAY#p=[$(NL#<MS#AMN#HMa#OJ]#UI^%*FO#5LO#ELS#J:[#TQQ&hLU&HIV'L<h(*JU)hG[$JE^#Q=W#W7]%L8]%G@P&J9R(S2P.QA[#n?h$e>W&SQU$pQ_$gQV*<;R#E;Z#H:X#K<c$O:T$J8Z3H>[#U6X$E<[$J8Z#O0B(QFO,-Sa#lGh%<MJ#CM`#EO_#FLc#JLX#LJb#T8_#U:d$@MS#OFH-jEb$P:Y#aBG$MCD*DIf&9FU#R<]$L=T#OFF$ED]#HFd(B>Q*P6I'Q@])jZ[%V]`.H8W$O:T$J7V$VYY0U?b%A<J#HTX#K?h#TL_$<;P#E<W#O<S$J8Z#L=c'MQM$aOb$TCQ#YU_,U;b$(Ng#*NR#OJW#ZIc%5LS#E[e'GPM#MP]#`I[$SG@)S#;)EON(CAH#W7Y#^S`$QLJ$L7V*JIH&cRe$VPI$ECH3CW_#[MZ$OPP$JO=#VM`$ABT%CIN$T9]#Y9d$E=W)CJ](gD^$JDH#^BR'T:a#U9^*MDG-CGa%7DQ#T7^#cFW$@RY#ERY#J@U#OGK)/P[(-MW#AMH$:LT&QKN$nJa,O#G+K8c'J2H-M>L#a>T#j>g'lLg%OIB#cIQ(W7b$R9^#V9g/MEG#aEV;/S[#LMA#R9Z#T9b#V5^#i:Z$FDJ#`6>(M>H)LMW#SK_$QGe#iDa$EIM$ILL,X7]%JDE.HRK.HMO#eMb$[LZ$oLh-ERO#S;X$CGf$<;c-ENP$BEc&/@`%EJC#R:[$H>X#L:P$B9U#XFY3Je[#LIV#N>d#Q9[#R;^#V7a#e<W#o>g$BEQ$3CQ&gQ_$JcG$^OT%7Oa&QLe$CLN$GMS&*KS+Q7O%L4U,MQL#YQY#aRi$TBN$HR]*^Z]&gSf(O)J$`I^$G>=#MNX#SHL'4@b$W7]%Q4K&G>M*ERK#XOf$QMI(VV`#W7Z$C9A#GEa(VQI$JQG#cQd.AAH#U:]$OMU(COL#cKc$OFK#[JV)LYg'GPM$7JK)ANN#TNa#YL_#^Gf$MLM#W#@$Q5N-A4F%TQV#aHe&H?E)HLD$e<g+@HT#J>Q#XOd&[;a#jGe$C<H#MDD#W6[$aCO$G:V-EYZ#J[K#QKU)U9`$O:Q&HHC*[8O)+NU$J[O$0RL#7LM#@MN#^P`-DDQ$>MH#PB]$BMF#WHe$OJg#ZFg#gLj$J&1#L?`$FLW#HL])*H^#R<]$Q:X#^E`&1IZ$L#94^Od'H=O#[<^#_>a$O:R#X9I$T*:(QDU$V(;$1BZ#?Be60@Z61Hc#96Z#`Pj$(NF#<MP#AMI#VNZ#[O`#dJb$5LM#OI@$ELR$SFF8Q<T#W4V%L9]$GBS$,AV(J3I=0?Y#9@a#Q?c$d>a#j<h30A`$j>j$E=Y4$RB#+8V#^Pe$/N[#JLV#TN`#bKe$7LN#MKG$0LK#QID%E#9)EHW%CE])@;L&YAh&R9[$L>R*B9K%E1J1H<P#TJ]#X<O#_>b$O:S)JDW$QCT#V#7%2?W#^@V#aA`$k>h%n:h20A]%k<b30Hd$dKc$<MR#APL#VQY#[X_$5MO#OIA$EMR'SCD*L<h%J#?$*BV$ASa$5Nd#EH_$HRa&0Nc%@Rd#mR^$2QP#QMR62GO#AMY%D^e#oCS'EL`*5J[$/AY$UOY$(<?$*<@#6Q_'6AO-9Vg'kO[#oD]%>Aa#h@T2>@[$EQ[$0OS#@MV#WNb$YJ]$VLV&+A])]Hj$BLE$ZCd$FKZ#NFZ#pFi)?Ic#R=^'0FU#9DT#GD]#L$9$1H]8[;_$H<P#O:R#X6C#_=b(JEV$QDU#Z$:%2B[#?Be$^AZ$a?_50?Z#8>f$J>Z#O<V#k<e4(NG#1:]#`Pi$<KR#ALI#J>]#[Pg#dJc$5MO#OI@#VN^$ELR#SGF0J#='H<T(Q=X#W7_%L9^$GBS%,?S'J2G=8?d$E<]#Q?c#f=`#j>i41?[#A>W#f?d#j>e$E;Y#J>[4-Ib#6Mf#CM_#^O^#bMc$0MN#JKV$MLG#QG2#TO_,ENW&HJc+Y@c&W6_$L>S#R3P'B=I6H=R#[=`$O:Q#X:L$T0<'JEX$V<P#Z>T%Q?8%^@V51?Z$J>Z#O:U5<MW#AQP$5LP#ENT#OIA#SGF#VQZ#[X_2AVc$5Oc(0Nd&@Pe#QMQ#hD]#oPW$2RO$,BI#CNi2AMY%mGW$oBY$2FP#D^g//AX$5]d#EE[$*<@$nFb%eAS00A]%G@[$hBV$H>X&7@J(V->+EQZ#aIY%0RQ#@MU#oLc.BME%KEZ%FK^$lJi$cJd)9ET$GD_#L:R$1HZ,VDX.e;d#hAX)jQY)2?`$K=f$E:X#H:X#O:U#f;]%J7X#VKN2E=X#H?`#U<Z$O:S3p=_$(NK#UJ`#g>U$<LT#ALL#HMZ#OJY#V:Y$*GT#5LM#ELS#TQR$hQU,Y5^$JHe#a<e'*JP(VHb$W<c$Q<V&GAO#L7X'VJ`#c?c)S.K,QBV$e?W#n>f%TGe&pSc$gQU%SOR'j<j$K>f$E=X#H;X#O:T%J6V,V?[#c=a)E=[#H<]#U8^$O:Q$QHJ$J5T(QCR,g<c$CM]#OEH#T8_#cCO$0LL#@MV#EN_#V<W#^;`$JJV-MDD#e:g$aBL+*Hb#,8R#cNY$VO`%HGe#OEC$EE]#L>T%G8Y&B<O#g<d+P3G&Q?V'^RY#gSb&JIH#a>_/H>]$E<V#O:S%JLK,VBa#c?k)TRa#YV`$HTW$O2B&GYh$MPM$TCL#aPb#f?i$HBF,GSR$(NJ#*GK#OJU#U8_#ZOe#c=]$<MQ#AMI#EWU#V;W#^<e$5LL'SIL$)IA#MMV#`Ib",
    },
  ],
  drums: [
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.0039, decay: 0.067, attack: 0.025 }, { hz: 99, fromHz: 190, gain: 0.013, decay: 0.01, attack: 0.0049 }],
        noise: [
          { low: 140, high: 280, gain: 0.064, decay: 0.027, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.094, decay: 0.12, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.067, decay: 0.2, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.062, decay: 0.22, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.061, decay: 0.22, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.047, decay: 0.19, attack: 0.025 },
          { low: 8000, high: 14000, gain: 0.018, decay: 0.17, attack: 0.025 },
        ],
      },
      hits:
        "~(B$+:9$&S$R/$*R.$)R5$&R0$(R1$(R5$5S%R0$)R/$*R5$'R2$(R3$'R8$*/BG'R.$+R0$)R4$'R1$)S%RA$$S$R/$:R.$*R4$&R1$)S$R;$&RB$#R0$*S$R7$%R<$'S$R9$&S$R1$)S'4=$0@;$./%)4)-;%S&S&R=$'R0$,R3$+R8$*R@$);8;&S&S%R9$(S&R6$*R=$&S'S$S$R9$'S%S&S$",
    },
    {
      strike: {
        modes: [],
        noise: [
          { low: 140, high: 280, gain: 0.0028, decay: 0.0025, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.0016, decay: 0.027, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.0087, decay: 0.034, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.037, decay: 0.034, attack: 0.0049 },
          { low: 4400, high: 8000, gain: 0.053, decay: 0.034, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.014, decay: 0.027, attack: 0.0005 },
        ],
      },
      hits:
        "~#8(:5/B8)*(70:/2)=55(3$748*/(;$2)+(3*2);/=).(3*15358)4)((6*2):/5/:(0*3(1*;52)3)65#57(9$1);.5<5);)0(1*5;/(109(<$<;1)8)*(2*6),50(2*0);)=;4)7)6(8$:)5;0(:*/5+G//6F7$2(0$7;6//(2*4)355(5)90:)752)6)+(6*6)94=0:)1(/*954)8/4)8)759(<$3(8635:)1)/(70&52(2*-(:$5(6$2;3):)/(5$6)0)653(:$2)7/:)7/<):)7)-(8$2A:/7)5(6$<)75-)3)9/;F909)35;)6)/(8$6)<;-(2$<);/.;3)6)3/6)7/;)<)4(8$<)4(064)6)2).),)5)4/6)-(=$:)8)1(4*4/8)5).),(3*4;.(503(8*5);)5)$5;)-)-5/M6)5/.(;06G1(8$;5<)-/75756)7)755/;5,(90<5:/65:5654l4);/8)3/95/(=0:)5)053/;);/754(6$:)2)6A-/.)=/25/(:*1/;)2G5/7G1(6$5;6):):)9);).;/(;$259/9)4)6)*(7*9)<54/5)9)55/)1)8)6/1",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.29, decay: 0.012, attack: 0.0049 }, { hz: 99, fromHz: 190, gain: 0.37, decay: 0.02, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.1, decay: 0.0025, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.0096, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.0096, decay: 0.0025, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.019, decay: 0.0025, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.033, decay: 0.0025, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.039, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "k>$6)1)0(;$5(B$'5$5#;$G#)%/$4>$%:B$$G#5#5#;#G#(@$%/$5#;#G%5%5$;$FB$$)$/$5$;$G%5%5$;$G$)%/%5$;$G&5&5%:D$&G%)&/%5%;%G$5%5%;$G%)&/%5$;%G(5'5%;%G%)&/%5%;%G$5&5%;%G%)&/%5%;%G%5%5$;%G%)&/&5%;%G%5&5%;%G&)%/&5%/&/%5%5'5'5$;$G%)&/%5%;$G%5&5%;%G%)%/%5%;$G'5%5$;%G%)&/&5%;%G%5%5$;%G%)&/&5%;%G(5&5&;%G%)&/%5%;%G&5&5%;%",
    },
    {
      strike: {
        modes: [{ hz: 99, fromHz: 190, gain: 0.012, decay: 0.01, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.13, decay: 0.067, attack: 0.0049 },
          { low: 280, high: 560, gain: 0.14, decay: 0.012, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.064, decay: 0.012, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.047, decay: 0.048, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.033, decay: 0.054, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.012, decay: 0.054, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.013, decay: 0.048, attack: 0.0005 },
        ],
      },
      hits:
        "S.(B$3)*(<$-)*),)()+)C5@)'/<;:/&;=)>/<)&/=;</&;<5<)%/<;:/%;<)@/;)%/;;=/';?5C)%/:;;/#;A)?/;)(/>;;/';@5>)&/=;:/$;?)@/>))/?;:/);?5B)&/<;=/';>)>/>)'/<;</&;>5B)&/@;=/#;>)@/>)(/=;?/(;>;&/>;</(;?)>/>)'/;;;/&;<5C)&/;;;/%;@)?/?)(/>;>/&;;5?)$/>;</(;?)?/B)'/:;;/);=5@)(/=;A/*;A)B/A)*)1/'5B/(/*));C)(/?;</(;?)C/=)'/=;;/);?5?)'/;;:/(;?)@/@))/=;=/+;B5B)'/9;:/(;@)@/=)(/=;;/);A5?)'/;;9/(;>)@/?)+/=;=/*;@5B)'/<;;/(;?)>/=)(/<;</&;95?)&/?;=/(",
    },
    {
      strike: {
        modes: [],
        noise: [
          { low: 1100, high: 2200, gain: 0.008, decay: 0.034, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.031, decay: 0.048, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.042, decay: 0.054, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.0076, decay: 0.041, attack: 0.0049 },
        ],
      },
      hits:
        "`8):),)*)')-;2),/3),),/+),)%5))')()0)7),56)3)5)0)3),/1)0)*)/)&)()1/6)-)-/.)2)(/7)()().)1).)+/0)/)0)051@8$)/0)#/.)-)0)1)/)-))56)/)')-)/)(/0)3)3/-).)/59).)3)))))*/6)0)3)0).)0)+52).)3Y8/*S'56)-)7)8)8),;3)1).)/)-/9/2/1)3),5/)0)/5*/4)2)/),)2)1)55-)0)*),)+)1/2)/)3/./,S';257)+A-),)-)-/9)4)./6)0))52)-)0/0)1/4/2)/),)/)05+),)()-).)./6)1)-)7)4)2)+;4)/)*)4)6/6)4)1)4)*)2)55,)5)//8)'51)1):/3)5;-)1)0)1)25/)9/3)5)'58)-)+)4)/)*5:/0)-/%/*A))(53/7),/(50)))))8)7)./75/)+/152)-)1)))+)//5)+51/+5/)*)-Y4/8M()'5,/0)2/(;.)().).)6/9)6/0),//56/9)-)+)'59/9)+//5:)1)2Y:/.S&;5)0).)5)-G.),)4;4/2)1))55)9)4)7)1),55)2)1)+/+5,",
    },
  ],
};
