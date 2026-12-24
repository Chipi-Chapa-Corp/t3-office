import type { Score } from "../record.ts";

export const PIXEL_ADVENTURE: Score = {
  bpm: 123.04,
  beatsPerBar: 4,
  bars: 24,
  width: 0.02,
  gain: 0.6,
  parts: [
    {
      instrument: {
        attack: 0.017,
        release: 0.0077,
        tail: 0.076,
        damping: 0.87,
        octaves: [
          { decay: 5.3, partials: [1, 0.26, 0.14, 0.039, 0.033, 0.027, 0.038, 0.021, 0.011, 0.012, 0.0061, 0.0002, 0.0018, 0.0036] },
          { decay: 2.8, partials: [1, 0.45, 0.25, 0.081, 0.046, 0.033, 0.062, 0.037, 0.018, 0.02, 0.0093, 0.0002, 0.002, 0.0047] },
          { decay: 0.7, partials: [1, 0.49, 0.12, 0.12, 0.054, 0.036, 0.068, 0.044, 0.022, 0.018, 0.0058, 0.0002, 0.0015, 0.0041] },
          { decay: 0.98, partials: [1, 0.3, 0.11, 0.053, 0.027, 0.019, 0.035, 0.022, 0.0089, 0.0065, 0.002, 0.0002, 0.00077, 0.0019] },
          { decay: 0.98, partials: [1, 0.3, 0.11, 0.053, 0.027, 0.019, 0.035, 0.022, 0.0089, 0.0065, 0.002, 0.0002, 0.00077, 0.0019] },
          { decay: 0.98, partials: [1, 0.3, 0.11, 0.053, 0.027, 0.019, 0.035, 0.022, 0.0089, 0.0065, 0.002, 0.0002, 0.00077, 0.0019] },
          { decay: 0.98, partials: [1, 0.3, 0.11, 0.053, 0.027, 0.019, 0.035, 0.022, 0.0089, 0.0065, 0.002, 0.0002, 0.00077, 0.0019] },
          { decay: 0.98, partials: [1, 0.3, 0.11, 0.053, 0.027, 0.019, 0.035, 0.022, 0.0089, 0.0065, 0.002, 0.0002, 0.00077, 0.0019] },
        ],
        knock: [[0.17, 0.032], [0.14, 0.023], [0.056, 0.018], [0.014, 0.12], [0.0028, 0.038], [0.0018, 0.021], [0.0016, 0.025], [0.0012, 0.041]],
      },
      notes:
        "#:R>7'Fp%(7O#.V_/'6M0.M>*.O^/#Bm&'6M%:M=.(#O-*Ak%']f$(5R$6M=)*Fj+&BV&#?T)*M<(*QW'$O[00Ie%6M>)6TH%'Vw'B7g/*M<,#:M$97x$12S(*Mb,?::-'6W#.2Z&?1Y**Mj$/Ke$'Kj#(BN#<Il%3<:(?BC2(Ek&03Y$?^A$*Bn93M=,/Wn%'5R#(5T#-4T#7^q$:;i/,R<>,AA72Gr%8J>&/6c*+3V#/4Y-,Op$+N`&,M<;F=@%=:i),;_#/;b%23c#96l.'Id#/Rc$-Q^%.M<-33Z'$6`$.Le)6A`$)BV%'>V#:V;&&7s0'7O#+5V#.5X':OD):UX%'5O#*5X#-5W#05Y.'DX#0Lq$*6V#/6X$-3W)6Y>9/6W$*1J&6[@+$Tb#*7Y$(5Q#06X$?H^.(3N%6VA-'1P#;Fa$<Fe'1A]#28U'.<W&+2M%6M@-(5P#/4X#91_$*,I0,Go#3Z=-(4U/+6X%3FH*3QE%*7x$'6O23HC+&HZ+?PA'(6x'?L@,'4Q#*5Y#-4Y#//V#0/T%?KZ-+4W%8_?9+[X$,[?*,RI**[e.,UC'32V7?M`$,L?;:V>1.Cc$$BR%(?R(:N@.'1O#,1N#03T/+3P$:0>9';d#+<k&:M>-'2L#,4]#-4[#05^%:EN-$2H#.1O%6M=,*HY'&Ek'6H`'*7[%B;;/$S](*Q[+*V<#6UV7<Rh)*KB83`D$?aM-'0Q#+3R03[@,(Ja#)<f$-Bi$*3Q*?7A%3#>(3UC8*7S$/:W&3LD$98j*/7X$*3N.'Th$+3N#-Dh%8V?5-T^#3@Z(,M=,)Pr#0Ic$1He$$LY287<)8@b00Br%*6[%8M<,0Bm$'5O#,7U.,=b$(1P%:`?8(8L&.E>,;X]1.V=:'5Q&.LD1'S`$(BQ+6^>*+Nc.1Hp#8?Y&'CS&6[A3)7R#*Lf#,5X#/7^#0Dh'$T`(6M@7'HW#,H[#;Ae$?1R%6M>,'6O#/5U0*5S$2OY$3L='=7c%3P^%<:b%(5Z#*5Q#/4R0(.R#?[<.'3M#*3X#,4U#/3`#02U#;4a.13f(?VB.#/[,&B^%?MB%(8t#*9Z#/:['?IF58J=,/If-8Jb$*C]'8<>,/7]#08`$'4N#*5T#-5V08QW$,M;11Ld&,K]&4Kt#:DW&8GT-*5U$'1L#/3R$F9P.'9V#+8[#,Bj#.:^%=_<,'4P$-/Q.09w$*4R#/4S%=[A-3Xm11M>-1LY)':R#+H_#5Gi+=M;2=Ia+.I?%:_u+'IW(;^Y-:[>&'D^5(@]$/9a$,6_$:VA1)@Z$-7Y$,Dk#06U&:Oa(:L@''3M#(@r#-3V#04X':N_*'O]#1Po$)BX#,BZ)?7c%6[=,'HW#0Dc/<7U'6+2%-7V#/7^%6TA-/Ad,6UE+'Tk#/Ll$*Sf**7V%6@[(*M<#=LV'*Q^*00S18M<,-9W#<1d$(3N#/5T%8KZ*#Zc&'6O#*6R$D=<63?f',N>$8V_%?MZ98N=-#:]$'4M#+5S#/6W/'8Q#*1L$=[>.,1L$=GI-69j$'7M#+En#,3N#1V@'1WQ0(CV$+HV+1M@''9].':Q$+A^+=M;&,6S$'1I6)*B#-c_#.[A$:_`,2Ia$(GV0.[A'-c`+.RL'47e$'3K#72_+.VP%'K`1'5M(3Bg%.M@'54^$'4M.'Za+*R<$6UV7&7K&*EF#=DU-?:_.7>N0+4V#/4W#86`#<7f$,5T/'/B#6`=/'3M#+3T#.3U#03U#?5f0.6Z$8e>2.BX&'?Y)8b@,+H_+8AN*8J@*><j%*7[#<5a$-5V.,W=$+UV",
    },
    {
      instrument: {
        attack: 0.0058,
        release: 0.077,
        tail: 0.21,
        damping: 1.5,
        octaves: [
          { decay: 0.55, partials: [1, 0.28, 0.28, 0.32, 0.27, 0.036, 0.11, 0.011, 0.013, 0.029, 0.024, 0.0093, 0.02, 0.013] },
          { decay: 0.37, partials: [1, 0.25, 0.29, 0.18, 0.25, 0.031, 0.1, 0.0099, 0.011, 0.026, 0.022, 0.0082, 0.018, 0.012] },
          { decay: 0.14, partials: [1, 0.15, 0.13, 0.064, 0.11, 0.017, 0.071, 0.0055, 0.0063, 0.014, 0.012, 0.0046, 0.0098, 0.0065] },
          { decay: 0.27, partials: [1, 0.13, 0.078, 0.034, 0.059, 0.012, 0.059, 0.0039, 0.0045, 0.01, 0.0086, 0.0033, 0.007, 0.0047] },
          { decay: 0.13, partials: [1, 0.16, 0.092, 0.14, 0.076, 0.018, 0.043, 0.0053, 0.0064, 0.014, 0.012, 0.0046, 0.01, 0.0067] },
          { decay: 0.11, partials: [1, 0.077, 0.079, 0.056, 0.022, 0.0092, 0.018, 0.0029, 0.0034, 0.0079, 0.0064, 0.0024, 0.0055, 0.0036] },
          { decay: 0.067, partials: [1, 0.066, 0.058, 0.041, 0.018, 0.0076, 0.015, 0.0024, 0.0028, 0.0065, 0.0053, 0.002, 0.0045, 0.0029] },
          { decay: 0.26, partials: [1, 0.071, 0.062, 0.043, 0.019, 0.0079, 0.016, 0.0025, 0.0029, 0.0067, 0.0055, 0.0021, 0.0047, 0.003] },
        ],
        knock: [[1.2, 0.023], [0.6, 0.035], [0.4, 0.038], [0.2, 0.03], [0.079, 0.031], [0.018, 0.033], [0.0042, 0.094], [0.0032, 0.06]],
      },
      notes:
        "#RYP$aIi$MYU-#3i/AWP.MJN1TBk-KF_0MMO7*At(I`S)/eg%;;f%W@U)_<W*POa/KE^,0Ie%WCS%]Gd$ILT&_:X)Y?U&&#g,=QQ#R5K/2Ol#WNT-QEt$HCu%K7P$RCQ*(#b&UCY0WXT(RHP%C#T)K<Z%WT[$_J^'(En&03x$1Dn5';Y#-@`*JC_.FM]'+It)+UY%RPT*3#`%I7k%R<R/T6M)PHR*R4I'd#[+_Dg$KHP#h@t3=#U#H@i#]Eg(RbP$+MM,3@n3YE]#_E_%R]P(;#e$,;m'RPZ-)@c$_#U$KGY,_#]$7di4&7]%EMX/#Gc$ROW)aBk(UBU*+#u(YGR$[Ao(I`K$]Jf.RCR(A_b#UV_%<#S&/6f%]#O,-Rr&?HY0FGM#ZOh#]Td,,@Z%KFS/R3O$]Yi/YT^,+=i&,Gf$YG_-RET-'We%MDS#YTe$WFf)6(X$8Is'YPS/h5v$-<k#dBv$WHj$REn,]Ig*H#Y'aB`/f9i%YB[/DML+H%f&MPW0HYk&Y#_&MEW-PNa$]Hm$Y;Q*RT`&p0f$WBQ)UIZ)T:O22Nq%,Mq)dAo#p#c%WA]%eCo'RVU#_Ik$MUX)>`n,YTg%/6W(KGP0RHY*$#c(_3Q,04l<_#m$ROO.*%Z&I=K*'he#.Jh%]?m$PFS)R>T*MM]%>ik*R?m%$S[$,Uh)MAV(RKX%PHg,f#^$Y>T*R<V'PFK0RPU0K_N#YYf.Y/M/RFT$F[L-'Yd#YBX'=DZ(-#S%,Aa%PGR'RNl7DbZ$WFa$YMe+EOj%FIT.-Dh$KJN&D_S'D^^.]Ci$-T_#J@d%*NV#<B^&HJU$RDg-$L]%32Z(FCU%EEf']?b%DTO#K4R'DSY20Bs))8o,KHU/_Ig%F`Q$+Gt&@#b(H6s$R6W/A/M$TDf,'Og%EET%FYQ%9`]&4#U(MHU&T@e-RK`.TES#V2i)$Bk+=Zo'3;]$MIS)I_P#]Qi%=^s)0Fc%_Lq#k#a%RET&Cbl&8?Q$.E`%'Ca%KEO)FKS/MJ[#YCg&$T['=ij#ZBc#]#N&,Wi)'9f$-+R%R=T-)F[$14P#W#_$Kda#]Li(F>V)W#V%Kf]*'J`#,I`'EIb#FMQ%W#Y)8>a#IQu&MNV-B.h%(.b8D=q&+8a((Ju%MPX+BHu+_Kq%f=c%(8l#*9n#/:n8,#M,'Z_%,Nf%MFV(WCZ$A)V&'AU%T9O)Y9R)TBU/P;P,;Ae&M>V*I?T(D?Q$_Cf._#X/UWV$#iY,b#U0b#Q%RCV+1ai&N;T)K>_%,Gc*DLO)8gm%1La*UP^$6(`-*Jr$RBR+F[k%'Uf&NUS*TAc$RYp,I>T#UDi)>MZ#BFT$8>T$aKh)YZn'UAV)IIT-(@c$/9e$,6]#@Sp$a_h5I#Q.U#_$B_a,1Pi%U]c$I][)Z#Q*EAs$;Oo$Z#^%*GX#.@Z#N^R*UVT#W>o9+il$(>M$NWU'U^^%]#P&ISw('Tg&NQT*UAW(F)W$PWc.IGR0KMv#U:M-?Hl%DHW7(Xn'W<j(U?U)W+P%P`e+0Hd%KTS0W4M.RFU/PRT#URU$I_e+=LY&UPS/DVN6PCU*W+[%0Oa%UAU/WCR%#Wp-Y;U3'@n&YBY$$a]#TSl-W;P(M5S&*:Q'TAS5YBT0W@W(UCX)TMW/UGV->^o%PZU)N[`%=JQ,]#]$U.]'0Ua#ADY(&7Q&NHQ/P7K()DU&$LW(MHP.YE_+ZNo,NYu)ZAj%NNX,'Cd%]#S$,Yg#WQp%$Nf(>Rp$ABp$<<d%]Je)WGU$'?k&YJW&_4[+8Qe%'VW#.`j$;`a$0C^#MAU(Y>S)T#O$WCc$_Ef%$Cc*Y#X%MZ_0?YU'Y#`$MCc",
    },
    {
      instrument: {
        attack: 0.026,
        release: 0.0098,
        tail: 0.2,
        damping: 1.5,
        octaves: [
          { decay: 32, partials: [1, 0.15, 0.12, 0.087, 0.048, 0.0086, 0.028, 0.037, 0.0033, 0.008, 0.011, 0.0025, 0.0052, 0.0041] },
          { decay: 7.4, partials: [1, 0.067, 0.054, 0.027, 0.035, 0.0041, 0.012, 0.012, 0.0017, 0.0042, 0.0057, 0.0012, 0.0026, 0.0021] },
          { decay: 7.8, partials: [1, 0.059, 0.022, 0.01, 0.048, 0.0025, 0.0089, 0.0064, 0.0012, 0.0032, 0.0038, 0.00089, 0.0019, 0.0015] },
          { decay: 3.6, partials: [1, 0.044, 0.0075, 0.0032, 0.01, 0.0011, 0.006, 0.0026, 0.00059, 0.0016, 0.0019, 0.00045, 0.00099, 0.00077] },
          { decay: 1.9, partials: [1, 0.052, 0.0062, 0.0025, 0.007, 0.0011, 0.0058, 0.0023, 0.00055, 0.0015, 0.0018, 0.00042, 0.00095, 0.00073] },
          { decay: 3.8, partials: [1, 0.07, 0.0075, 0.0028, 0.0078, 0.0013, 0.0067, 0.0027, 0.00066, 0.0018, 0.0021, 0.0005, 0.0011, 0.00087] },
          { decay: 6, partials: [1, 0.041, 0.0063, 0.0022, 0.0059, 0.001, 0.0052, 0.0021, 0.00052, 0.0014, 0.0017, 0.00039, 0.00091, 0.00069] },
          { decay: 7.1, partials: [1, 0.044, 0.0066, 0.0023, 0.0061, 0.0011, 0.0054, 0.0022, 0.00054, 0.0015, 0.0017, 0.00041, 0.00094, 0.00072] },
        ],
        knock: [[0.025, 0.0087], [0.12, 0.27], [0.14, 0.1], [0.068, 0.07], [0.022, 0.065], [0.0065, 0.071], [0.0025, 0.16], [0.0028, 0.037]],
      },
      notes:
        "$F`W#_At74@m#QMp#_<p$-WQ#/V]#k8p$RM]$JGl#TGr,EDZ#GE^#fCq$(Ob#YCb#mBu%_Ci%k<o$C;e%F7I(63W%:Xh$TBo$-MT#AKX*H7f$_7o$KFU#W8g#d*R-8Jt$RMd#_Ds#k8q%MM[$FLS,(#Y.J>g$]Hu#_9m#d7o$KEQ#ZFr$NSe$BZ]#UJs,d7p#p7u%,Va#-[w$k?u$+Vb#=Qk$/B_#29[#?Bh$:B^+=LV,JCb$d6i%KEK&G:j&K#N%F>j$0Id#d9v&BWg#NTh$ZFp$IL]#UIv$k9r''Vg&f7p._8n#k8v$PHi$=QW-97]$d5n#p6s.EAm#G?i#QEr$f=m$_=n#d=k.i6x#n6m$b4m*#Xi%*Mu%dLn$FFn#MNs$Y9g&QDj#fCm#k8p):9i$;7`&K<F$G>t#dIn%k6l#p8l$KTL'U9q$f@p$E#C%RHQ$WJd1p7m$_+J$-@`$d>i$(8L$FSX'?Zt$YGq($W`%BIt#C<c#ESh$7^r#_7e%FMV-+U_#-Yh#8`i#D_[#PWl%RPe,^7q$&O_#_7q#k6n/m7r(N8g#]Po)=9Y#D[d#kCt$ACr#K8X#WBq%B@i$a>u$$Td)PRc#i=p%+#E#2Gl$4Ef#HBq%(Xh#KHX$PUr#a;o$m8q$T9X%8EF,a:r$W8`#dBv#kAq$i7j$3-W#I#H(?N[%KNo$8KT(,IY2J=m#k<l#m<o$<Fu#f:l&A:e#B:i)(;]%k7m/-QY#5Bp#W>p#d9l$F[Z#TGp$KGe+'Lk#(;W#=Ot%Y8p$4'M-HFh%_An#a:k%MUT%&7M'FTO+08^$(Cl#_Iq#k6m%ROc'YQt%aBm'b*Y#n3j++#^%5cw#?Fq$0Ln#>Fn$f9p%7ap&K>r'B_O#NZb)'>Z%-8`#k<u$*Dw#+2Q'<Uu$G:g#ZIj#b:q#gFw#i:k$?9Z#E8Z('6K#_>s#d9j$KHT#W:j%I[V+.Ro%97]#W9c$?HR'+Bp,ZOw&*9m#UVt)WGq$d8i$KFT'28U(_<k$'5J&IMc#NMe$ZGp*'Qf%-4V#.Ks$f,a/?`N#Ka`$FZU%RZs+8Bt$_#P#k/f.(5N#/4O#f7p$MDP$H<n#WFn,*7P#/7Y#f8o(3N[,6<g%D#L+&Ho#(Hi$-Hd$i#P%7<h$+9_#<;a$_Lt$KXR#RPa#dEn#fFr&/<V#C;b#E;h%(6N#WQg$D6`#m6q'RLY%KUn4'?Z#-Ah#_?j%PRe#]Bn#a.N$DMN+'Z]$+9a$Y6e#f,R$MPY*%Fa'REk(a9s$f5g.I<o$W7a#f6r#i7r#k8t,?UW#TQt$8W]#=9f#DJc#PJk%d7r';;k$n7o$b4h%a@n$i>p$DJZ#PGd%]7j#d6r+HKr$PFo#RCm%8Og#DJ_%+JR%$R^$2Nv%,Mf#4*U)p#Q&KBo'FVN%MUT,_7l$R5K#k#P%f>o%,CX#69d%MSu%KIf$aDq%_8c#d4e'RE[*_8k#k7n$'1L':Ln':=k$$Ia$'=f#]<r%(4P#/4O.04i$*-V/_Gp#aHx$FRk#MMV#YDv/k+^-(7U#k9u$Z?q#]@m#_7e#j7r$ULq%BSa#NOi*.Jb#6GM$0C_#9Mp$i9m&&EX$;Il$_9s$k5m$R>^&?Mp$'7O%Z>i$MMY#N$C#U>Z,']d#(W[#.I]#1Hb#R?i%F?R#_3d$-_m#E>U$ALp#Y?n%=[q$f7h(+Yb$_7k%6UO$=UW#NUj#PHo%BU].0Dj%_5j#k#L'<Rp#ATt&L@t-_;s$2,K#k5m/FET#k6n%YYo$WXn,E7d#f7q(_>[#d<d#p:l$W7M$K[b$k?m&'6J#*5M&?[Z+(Jl$/I`$fCo&:Nq$=Dd$KWw#dCq$_9q(i9t&FVV%?UM-3RX,.Qn$]9m$P9]#[4h$RHk,'8S#EOn#_8k,$Gb%C]a%PLf#]?i#_@m#a6o$KJV%<Br2_:k%-Tq$a>s$T=f$+NT#?NT#[<t%HJw$RDp%PFj*];j$W9n$D[i&4Hh$Y:q#_Fk$R<g&EEe&P9_#a9w&K4I$<8[*D<_0]Ao#_Cs$KMV#WIq$PNh,J<b$d7j,$Jd&aAo$RU`#YCq$MWW$F`^+(4[#=;k$H6h#_6i#f7v#k5l$R6V,6@f$/Wb#Y<l$-[]#=Mn#f2d%TDs+(<R$'Ob#NDp#R]n#_Dk$aDq(Y;q&+@['K;j#f5m&-VR#A`l%:Vm(&Ja#H?p%_#H#k6s%RKd+?9f*MQk-=Zu%fCr$(Bp$Y.]$MIX)B_N#I_e#ZSu#]Qw%UTs(;Fl%1Gk(;Bf$GIl&/Fc$.Ef$]Iv$W>s$d6i&IZU#ZBv$NZb#_:h%Y7o/2A[$MJS'K9[&UPv*;Jn&W8o#k3m/ULr#d5h%KdZ#ZFv#_Gr%EDZ%Y8r$F>R(d6g-'Ja%YIm%FMZ-(5J#f7i1R[T%W`f)JMf%d6d$7-S$K_Q,FCu$-Ab$d;j#f@j#h6r%,;X$G9k$E>u$'3K#Y8h,#/]**<h$/7e$EAs&d=f$(8R#/:k#D8e$H4b&?IQ/)Bc&_=f#d9o%]?i$DON$<Ms)+>b&Y7f#f6j%MFb%-Ln$PF_#]Gk$G>v#d:o#i;j#k8n'/Ck#a>p&_=k,m;p$>:n#a:r,$T['LQs$8QQ#?MW#RGk#a8v%DO`#Hip*0Ib#<Po$JOr$Y7h#f2b$M>S&3Dg#4Ic#IB[#KHi$BLp#b8h$U@l$]Fk'T?f%D?N$K<R#P<]#W;g%)2Z7K:b$PXT#UWb#b=o#d=n-07`#57a#87_#E9i#i7u#n6o$16]#:8e#R6n%=RY,'7S#]Ft#f:w#k8s$_8l#dCt,=IJ#ADu$(I]#+HX#1as$$M[#'La#2`m#KNp#Z:k$:Cs#g8o$N;P&ELu$WJn#dBr$_6o$K>O%,Gp#0PX$]=q%i5l%0QW%DL_0bHr$5Gl#n7s$UPf)PMU#d@w$5Er&'7O#k8o/'UY#,NT#g:l$Z7g',Ra#/T_'-Q]#/M[$:_K#F`_$ALT#RYk(CEq$JDi%b6h$I>R%M`j$@DZ$ZCl$_<j&M]V$'I[#F]Y$g8l%N;I%*E`#b@s%,Fl#n8o$FZQ#RZi'b;k1K7`#_@l%=PH1)@d%/Cl#D:c#U:h%P&N$aFs%=Jg'ML[#RLg&Z8d%B_S-bBl$U]v$I]T%]Go%_7p&0fu%BZW'>Ot$;Ov$,H^#0Dd#g7k&bAu&n7n(&DT#(Gn$HLb#]El#bCl$ZAl(+7R#/7Z-#RV%ZMk$g8i(K9h&UKl,(SY$g7k%.F[%1:Y#2;o$b9m#n7m(HQt&=L`,9Wo%]7q#b3d)$La)WIv#_@n$DRb#]Hm$KMT%PPj7]Bj#b7i#d>r#i=p$IFP#U6b%W-D+)Ii$'S[#5Lo#_6q#d7k$K>N%-R]$+Q_$b7m#n7t)d9u%8VM#REl$DV_$+Mg#?MX),Mi$;<e$d:k)n:t&U.G&=7V%DPl#KMV#Pbk#_?p._6k#k5k/bBr#dDu#n7p$PRX#]Eu,3:i$'8N#n7p/]9g$9Fx#i4h$DVU#WBl4]6h#i4i.0OX#b:n$'9P#n6m.5Hd$d8r#p/d*IRl#PMT'ULe7-cm#Aah#F`]$:_N#RXk$TSt+;^k#KBm#L>n#d8o$GDa#_Ck#p7r$aEo&F`i#UB^$'BT#>B`#b7l#n:r,A[W&-cb/f8o,TQj$RQk$MNr$>Cn#d#P$(8R#p5l%.Tk%>Iv$b:p#n8p&a@s#m?s&6:h-RNo$MMo$=7b$b6n#n5m-(^o$'ZZ$]Dr#iBs&5Yr'BU_#N[n$6UO-*S^#b.Z$IEM&3BV#D<a$0Ug#W9s#ZDs(g=v$MCc%LSp#NHa$6NM&BL[);Dg#CD[#EIi#II]$4HQ#AJ_#]Iq#i6n&Z@k)$Le$KIj$f:r$G9i.(8Q#-7V$f7m'gEr$BQP#GCp#NSb#UJg#i:n%C`t$E#E#b@k%/Ds#]Hr$<:Z#H:V#IJS$-0J)NYw(-Jp#E8l#M<e$=?r#b4r$g$R$NNc,(Lh$_Cp#a:x$KZW#PZ`&$Nf#DZN+iCn$]Jq$O:Q%+Ff#d?r$'BR#*CX#/B_#0Hq#2B_$k8m$GAm&@9e(KSU$]?n*-Hb#fBm(>;k#H9k('^o%(8R#-9_$]Bk#a6i($Cc&8]]'f5f%MZX$a?s%PLg#i:j$I:g#d8n#k8m$W+I#]5_'RJp'?Yx%a7o%Y#Q#f1b",
    },
  ],
  drums: [
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.41, decay: 0.061, attack: 0.025 }, { hz: 99, fromHz: 190, gain: 0.5, decay: 0.02, attack: 0.0099 }],
        noise: [
          { low: 140, high: 280, gain: 0.14, decay: 0.041, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.05, decay: 0.012, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.0098, decay: 0.012, attack: 0.0005 },
        ],
      },
      hits:
        "#(S#S(G.)*)2S4S'S)M')1)1/(A$S+S.S.S&5&/'5&/'G3S(A&)#).))M%/'S)M.5+/'5,S5S*S(S7S(/.G(S*/-A#)-),M'S,A%5/S+A+59G3/1S/~)+S7G(/'5%G-M(S5/0G)SAA951)%M3A25.5$",
    },
    {
      strike: {
        modes: [],
        noise: [
          { low: 140, high: 280, gain: 0.00058, decay: 0.012, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.0018, decay: 0.027, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.0031, decay: 0.034, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.0043, decay: 0.027, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.01, decay: 0.02, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.022, decay: 0.012, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.016, decay: 0.012, attack: 0.0005 },
        ],
      },
      hits:
        "#+;&;)S+S+;+S'~)%S';*;#;(;#;+;%S*S';)S+~~`+;+;*;';+l#;);%;+;&S%;+;$;);*;+S);%;+;&S&;+;&~)';*;$S*;+;%~)'l);+l(l);*;&l*",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.17, decay: 0.034, attack: 0.001 }, { hz: 99, fromHz: 190, gain: 0.086, decay: 0.012, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.0079, decay: 0.0025, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.0032, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "#,S9/-G./3;.)05.G1S7/.G//.A0*9(3/(.=6)/,G5//G+//G0/0G(/.)5/-.A*4/)G,/-G4/-55)2):)+/+A4/)S8M35//55,-@I//0G*//G/S-/+G./+/1;.S0/+/?55);)1M3/6G,/25,54/2G+/0565///;2/&/9G-//G,/7G1/1G+/8;//-/9)1G5M4//G//#/.;./.G//25653)+M,/+595./5)6",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.49, decay: 0.048, attack: 0.025 }, { hz: 99, fromHz: 190, gain: 0.6, decay: 0.012, attack: 0.0099 }],
        noise: [
          { low: 140, high: 280, gain: 0.15, decay: 0.041, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.035, decay: 0.012, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.01, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "#0S<S/G(),)+$BR%-BI-S.M0),)'/1A7S*S(S(S251/150/2G&S-A2)?)-)/M3/1S+M*5,/15+S&S-S/S%S./)G1S,/)A<)*)*M/S+A35(S+A*5$G%/(S(S#S*S&G-/654G(M-S'/(G,S$A$5():M(A&5(57",
    },
    {
      strike: {
        modes: [],
        noise: [
          { low: 280, high: 560, gain: 0.0013, decay: 0.23, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.0019, decay: 0.22, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.0053, decay: 0.21, attack: 0.025 },
          { low: 2200, high: 4400, gain: 0.013, decay: 0.21, attack: 0.025 },
          { low: 4400, high: 8000, gain: 0.018, decay: 0.22, attack: 0.025 },
          { low: 8000, high: 14000, gain: 0.013, decay: 0.23, attack: 0.025 },
        ],
      },
      hits:
        "<$~~`#~~~4%~~`(~)%~~~~~A#~~~~~v)~%%S)~~`&",
    },
  ],
};
