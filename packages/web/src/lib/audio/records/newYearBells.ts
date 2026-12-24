import type { Score } from "../record.ts";

export const NEW_YEAR_BELLS: Score = {
  bpm: 96,
  beatsPerBar: 4,
  bars: 28,
  width: 1.4,
  gain: 0.81,
  parts: [
    {
      instrument: {
        attack: 0.0039,
        release: 0.35,
        tail: 0.28,
        damping: 0.0005,
        octaves: [
          { decay: 0.94, partials: [1, 0.04, 0.07, 0.0081, 0.014, 0.0091, 0.01, 0.0032, 0.0036, 0.002, 0.0021] },
          { decay: 0.94, partials: [1, 0.04, 0.07, 0.0081, 0.014, 0.0091, 0.01, 0.0032, 0.0036, 0.002, 0.0021] },
          { decay: 1.2, partials: [1, 0.052, 0.053, 0.0073, 0.013, 0.0083, 0.0086, 0.003, 0.0033, 0.0019, 0.002] },
          { decay: 0.71, partials: [1, 0.099, 0.088, 0.027, 0.059, 0.026, 0.027, 0.0072, 0.0086, 0.0046, 0.0045] },
          { decay: 0.52, partials: [1, 0.02, 0.029, 0.0057, 0.003, 0.0024, 0.0011, 0.001, 0.00084, 0.00058, 0.00077] },
          { decay: 1.6, partials: [1, 0.0013, 0.00085, 0.00068, 0.00078, 0.00065, 0.00025, 0.0002, 0.0002, 0.0002, 0.0002] },
          { decay: 0.21, partials: [1, 0.0059, 0.035, 0.0094, 0.01, 0.0086, 0.0025, 0.0019, 0.0015, 0.001, 0.0014] },
          { decay: 0.78, partials: [1, 0.0074, 0.055, 0.012, 0.013, 0.011, 0.0031, 0.0024, 0.0019, 0.0013, 0.0018] },
        ],
        knock: [[0.014, 0.27], [0.024, 0.24], [0.055, 0.26], [0.1, 0.25], [0.03, 0.19], [0.0068, 0.26], [0.0062, 0.26], [0.017, 0.28]],
      },
      notes:
        "$Icb$:Ti#>Vf#FYT#Ha`#N^O#RcV#d_Z$BVY#Kae#YUc$3Y_#9Tb#?T]&ITN$6Sa$ZMg'FRI%BOO-B7a'FEO%dbj(d+H$TNi#UWe$kQf#pOl$WPB+19h#_^=(_^G,B#Z+i#?$ZKa#pUi$]JB)F#e%B#`0[ed$k#=%3@`#g^K%_cb-_:G=FZm#WTg#X#E#geg$nXc$ZQC*2/[$3Po#fWD'Z#H5p#J$C5f#HVj#NSj#]N@#iZX;7Hf#B@a#FRj#NVY#dZE#l]V$PW?#`HC/BZp#PEI'd4P*P#C%`aa92'Z#fYF$3-f.f$Q.]G`$38_#4Ti#gTB#keT$9Hf#@Vi#BYk#KXb#LTZ#ZUa#_TE#bNc&N]K*NFB0=Il#>dl#DOd#FNd#kZ@#n]Z%12e#RO;#bOFCk/I%bVb/W2M#gVX#iaD#nXc$3Qh#:_m#;ae#Hbf#I3P#dRh$6IZ#ZZK$KN;-K.C2B#a$K#F4K]Y%`R=#pUl$NXE#RTD#k__$5Wd#GX@#WVF)bVG%1-Z#GMa$N%:(f^G)R_]%d;<*Neh$ZR]$g<>(b`h%Ebi#f#5#m[f$2J[$YbT(dUW$k39)gI@&3Nf#4ej$YPP(i6:%25U)WSh#XE`$LIl#Z#8#nSb&kSQ(F>_&ZeT#g3F'n#B%18W'[`a%]Nf$3Of#JOo#iG6#kEP$2K[$_TJ1l]<#ne^$EEo#WTg$FKg#LUm#ZA<#gPT+Z#I'Z#E,`cc#k]@$1;d#nSW$bJ<)ibQ$3>e#C?i#HOg#pVf$2Lf#]MD#fA;9iE9$PLh#_HD$2&S*f#A34W_#7T]#<Xg#J[[#pba$TTC#[LK#oYf$ARI#KYD%PeM&MSL&aPi#dJa#mYl$[#<'i`N%]=8(PSQ%AY`$_:6'H#G)@1X%[->.kd<1TM_$IIe#U#E#pNi$?Ag#d#H$WN<*ERg#fK9#mXc$2:c#YWN)Y#A.Y#C)8JO#MCQ#cCa#hWh$<P<#[N^#k`B$AXi#OTC-<>F)RGW#hed#mPb$FXZ#TXF#aN[#oWo$7Ua#CUN#DPC#POD+TOL'BeO*UOZ$KVh#[?H#pdl$HQ<#JK_#WbN#daU%6Ib#<DJ)dSF$Pe]#WHF,W#M0<Zc#MNV#[eY#i^H$3Vd#OX@25AU#6AP#;TT#FXN#YPW#c_W#oYe$<RE$V^G$KbO(FOB%hYI&B]l-TJX#oUh$Heg$VSF#[V;$2ek+aY>$7Mg/6eh#URd$9Wd#:Xg#Mdd#WRG#d_W#kYg#pJf$OTA$JRD#gOl$?]G#IRW(dSF&W#A)4ej)KeU$8Kd#c_K#fZj#i`i#mOf$@Y[#YYM$F`D$=Kh#MdT'ML@)PLK$Bej,D]b$HX[#_`@$RUG$:LH#@SX#AV[#JeH$IYb(YYK#c[J#fSg$mYf+JUE-JeY%:]f&3Fh#aX?)F:G5Ged#oUh$H9P#[eO#gPh#hS`$8>c#JXG#ORD#V^;0:Tg%aZ[%J-B7^#H$2*c%[[E'cTh%9Mg#APa#YMY#kaE#oXm$?Th#MSF#eOn$FVC#HUc#QQG$4Of+V3>$OTg%@Oe%:)_*YN_#[C<$XMm#he^#oZk$V)>$Q#F4MZc#V#E'hM>%1=^#2,e0QKd$R%J#mXi$a#O$TTD)jVG%3;X&T#F7;Nh#<ek#DLc#HM<#WQd#[cT#fN_#mUh$1:e#7Og#?Pk#B[_#YPI$__9+Y:g)cRC$2F_*[T=2;ao#hKh$66f#MCX$OXD#_]F$2Sm)YZB/OOO'6DR#:CW#^XB#fKl#kOj$?LZ#RXJ#Vee%ACO(C<E$37`#TYB*c#V,Ve@*HIg#cX]#hZL#jMf#oan$VV=$1:c+^FM(R_^$Qba#aJ]#cTK#mVl$TRE*D[j#fVK#kZi$RQE$VMG'^BP,OS]$Jeb#a`E#jOm$QOE)NL_$Feh$7Hl#CWd#KeY#iQk$4Km#LMA.Bec%_JZ$kPe$RWM$VbE);dh#[SV$6bj#Bbe#HOA#YYE#eUp$7em#<K_$Aed'cXd+Ld`$Ic[$9Mb#J[D#XXA*eM_#jWK#l_e$OOA$4]g&V^F*JSI#Mek&L^Z$9F_#Hdc$gGf%RYe(B_^$K``#eMi$LL@.XZY&m]H+:?Y#?K[#OTL#k[j$_AZ#f`p$RPH2kZH*WY]#YK@#fKZ,_O`$97j#RUG'm^c&TTj#oUl$cN]$JRi#VNB$PTi'dSDIW#Q%[]E$1Oc$2ed)cO^$9Y`#@KS#ATa#GSW#VUK#YGQ#jSi$I[c#J]L#ORE&FTC*JKH&F>E-_X<1J#D,BR[#aH^#hZM#m]j$?UB#O[f#TVH(_aM*?$B/fWG.h#K.VRo$WMb#a=e#d]R$4Rm#8Tn#JSd#KOZ#Y.?#m]g%MUF*Y$E,Y@L(3>k$2;a#cUF:9ef#;Oa#>RT#HR]$5Kb#?SD#IR_#RVK#WaC$6G]#J[G/?K]$^e^$[ZE%2Nm)Y`B(WeO([`S)22a#_bC$1Em(?e`$fNk$KeW#[^J#a`d$MPC2aTF$4Rn):Qh#LOd$HPX#][?$5Pa#J`H#c`g#gIh$I][$=Am/_[E$cSM%28b$Me`)CLU#FRE#_bS$4Nc#=Sg#He]$>eg%IeW%7de$eKm$6E[#BNW$HUF$TRa'9N`#@LZ$LMW$gQn$J]K$NU^(fWk$ce_$MQC(PTc$kVi$RYJ*jSd#oWd$VTC*[]C#kXp$@[p#cOW#gTn$JWI#OcM#RUM'3IV)9Wp'JLK.O#K1[DL*MWb#aYD$BOT#RYI#dMc#kVk$HOC#OQH#TR_$?[X#WZO*?G@0O#G+a@B3BFg#S-Y$T<V#jMc#oZl$3Fh#d.@$VUM,H#T,dLN'6>j#:9l#LId#MLZ#hSk$55i#OVD#[]d298h#_DZ#kWl$RHB(;Tm%[T=#aF]#hWh#mXn$TSG)^eo+E`i$:]m#ICV#MRW#dZl$Cbk#JNZ#hPc$KZE*ONA29<d#;ek#YVV#cMd$4Vl#@U_#FUE#HUd$>Vk&FSN$RM^%_[B$18f25En#fLj$9Zl#MWJ)7Up#:Oh#[MW$hYm$OTE#cHf8NOZ%Y^H#]^[#dSn#iSm$26p#PWI*FG](BMh'1Cb#2Ig#[aC*cVH$37d0^Wd%9Od#@`g#GOg#H(M#L^d$2Pi#gej%JVE([]F%aYI$5#`0_XF$1;b#2;b)AEd$9^h#KAS#hXO$MXC&_TJ/fVR$3[h#_LG*8MX#;eh#ieI#kYn$4Wc#?QT#AJD#ORG#PPO#dS_$WSJ)P4@+PeS#m<A,kFA-_#H'hbL&1Fg%mVT&RM]$aL`#kK?$FA`#TTI+Qed(iMC&2CY*MP[#hSK$0:h#61i#ORB#[FZ)kZS,=cc#_O_#aO>#fCg$RSH);EY$7Fc#NOb#]_e#dWN$3Fb#6Jb#9Ge#Bc^#PZG$?SA/?1E/P#I1TN`#[X>#cTg#o_i$:R^#HKn#VVO#jNh$6<N#AQT$OLH$CYN-C#H-_YE*;Wh#aOa$6Nb#@Na#RRa#WH`#mYl$PMG#TNF#hXh&DTM+B#E/k^F$04p&TV].P-S%_WQ)B#X%3#[#4-e$dYP(_#R/d9U(WIZ#gUN#mah$:Xd#;Rc#HS^#PYO#YVL$6Qc#Ie_#NMF#RTE$JPD*N;D*R#c%D.I(fTG$3Tp-N.K'Ja]+T6_#p]p$B:n#UAY#dU`#k`c$WNB#m_G/W#I-H]l$MVa#gbP$6Tm#AC[#JDU$KYE-K3M/i1n$28o#kcH2F`k#_M^#fec$RZJ*f`I$2Dh$3-m6R#M%WSl#XPd#g#F$n[d$15g#ZFF%k_H+Z#E03Ic$4>e%ZJF7VRk#W#K$@:g#EWi#KPi#mTa$YF@+W#J-Y]Z'fWF$37f$28a:5TW#9UX#AXW#mTl$>MW#@US#NbO$BXK)I]b#YWW$cMb$>^i#F[K#H]Y)6Sc#LYW$IUW$JZJ)hcm$KWC#MZJ+?Xe#aHk&MYO&gOj$ZHZ$NVE);Sf$]CY#iUj$PVH$DSh)=Mn#_P`#kXm$RWH0ZKd%];C#ieb#p`n+]#F3_YB$1=l1hNm$5PZ#cQO$9WZ#MSL#QTQ#TUK#VbK$:RI)Va>#^WA#jXK$RWH,3O[$J-K(YQ:#cLR#f]I+YD:/M+P%T#E%cM^#oXo$VZ@+38Y#Wc@#d`S(WWF*YUS$RAX%;^p#Fef#aFa#h`d#mTn$TD>",
    },
    {
      instrument: {
        attack: 0.0057,
        release: 0.012,
        tail: 0.16,
        damping: 0.0005,
        octaves: [
          { decay: 0.28, partials: [1, 0.1, 0.021, 0.016, 0.019, 0.016, 0.027, 0.0072, 0.018, 0.0067, 0.014, 0.0041, 0.043, 0.0072] },
          { decay: 0.28, partials: [1, 0.1, 0.021, 0.016, 0.019, 0.016, 0.027, 0.0072, 0.018, 0.0067, 0.014, 0.0041, 0.043, 0.0072] },
          { decay: 0.24, partials: [1, 0.8, 0.045, 0.038, 0.049, 0.037, 0.059, 0.017, 0.041, 0.016, 0.032, 0.0098, 0.075, 0.018] },
          { decay: 0.35, partials: [1, 0.11, 0.014, 0.014, 0.033, 0.014, 0.019, 0.0056, 0.012, 0.0056, 0.0079, 0.0034, 0.0085, 0.0046] },
          { decay: 0.39, partials: [1, 0.13, 0.011, 0.011, 0.032, 0.013, 0.011, 0.0038, 0.0078, 0.0039, 0.0046, 0.0025, 0.0044, 0.0033] },
          { decay: 0.16, partials: [1, 0.073, 0.0071, 0.007, 0.018, 0.0087, 0.0076, 0.0026, 0.0053, 0.0026, 0.0031, 0.0017, 0.003, 0.0022] },
          { decay: 0.31, partials: [1, 0.23, 0.013, 0.013, 0.033, 0.016, 0.014, 0.0047, 0.0095, 0.0048, 0.0057, 0.0031, 0.0054, 0.004] },
          { decay: 0.31, partials: [1, 0.23, 0.013, 0.013, 0.033, 0.016, 0.014, 0.0047, 0.0095, 0.0048, 0.0057, 0.0031, 0.0054, 0.004] },
        ],
        knock: [[0.22, 0.28], [0.66, 0.26], [0.87, 0.22], [0.59, 0.052], [0.19, 0.074], [0.039, 0.033], [0.0042, 0.0039], [0.0065, 0.004]],
      },
      notes:
        "%N^Z&5Sa&6S_&BTY&4AV&UGg&FJV*4M`%7Df'FHa&3Rf$Ne[-19d.F;d8B#m~8CXZ$3T[,MSc&BZf(P8jZ_TQ-Z_^09[_#PUW%12_?OIi62[]#JZT$AeS#MUV$92N-E'Z%IXZ0B#`5K]h&A9J$GXL+1-O$N%S(3Wa)BCa#R_^%29Z-3X[*2Jm34el+25gRT5jvHaE#KYH,HEK'HHM,kVW%]2V,@1_%[-Z/1:`0TMg%>Bf#CEj,2:a:?L[$BUS$03`)<WW-6TR#@TZ%BOR+APZ(f6[*?K^$HQM%6I])3E[%HBT+W#^(f#_+9#S%2;T-Mea';TO$BSS$CbL$>FN*1;U#2#J'F3M,S2P&17](X#V%4F^,^E])9Wa$;7Q$<SP$?]K(3#M499R#PdF$2:]/Bea%d#U-9XD#=WR*FYJ%JNF+FAO(F9W(:]Y&3Fb#4E^+M9Z1YG^&5TY#6TZ$95X#@YU#AYY#ISX.9aj#M<^'aZ]2Hde,1?i*@NZ$DWV$FVL*cYS+F=Y=MZi)1=d2;Ec#?Jl,4Gc)VGi4E`Y#JK`$1:]#B[_$6N]'HGZ.2F_:66b$AFa$10W+MBa1BTO$9;[+37Z*c#^-2Og+1:X1;4e$2J^#F:_)PQX&34^331U*36X#7Ha#;dc#B3R.LC_&P?Y%93_$22_*6b_#D#P#EHa&TG^-D:d&@:S$11b#52T)MUP$3]_1GLc$@eU$5Nf#66Z#=Hd$IHV(NF]$;Fd#FJb$7H^#<D`#CZ[.L@_'J3a,6aS#9S`#AQT%C^T)CG_'CBW'1:h3DVa#P:[#_Of$97f*TT`$H9c*3TcS6eJ$5aM$>bU)?BM318](6#[4;d]$BRl$AZS$1:X:2Dd;34V$AT`:2;i7Y:l'?SM#ASS,D#]+14V3[`d*1Ed)FGn$5el#A'U%18_237_*@YW$2Ke#J`V.9eg)28`)9:Y$18[#;:^#@RX$5=_+;AX)5LX%J]Q/Oeg&D4W*T]X+5dS$6dO#AWV$93M$FeJ&3IU'JXS%9W^(R#U-O#a)M'^(O#d+:Xm%37]$A_Q$HOI$?[Q0?-W(RUd%JX^5M#a)=Me%3Fd-H#i0:9g$AD`#[][298f#=5f#D9a#f?l,2Em$17[(^ef,6ee#HPb$9Cd#A[Q+6Q['R?_.9<]#;e_#CKc$4Va$5G`#=<e*18^#2#X1J__$5Ei$9Ze#?O_#aM`,A7W#CIi8:@i%26e#B6^#C>e#D<j.MJc(1Co+37j3=Fh#I`W$16_#52U,5#[*J'g*1;f)6<k%?^`$19X22Ed+2:Y#5TW#=RZ#@MS%H]E/HFQ.0#X*A:^+2Dh$1F])Q8a,Qeb+3Ec*:[h$0:c#61a#A;Z-M%c)33X+ARRL18[#9<X,c6]11=d+7_V#CGV;04iT7^V#CeO#D[J.7:^$BOX/27^'dec,Jae,B:d$27e+WLh36T_#9:Z#ACT-7Ci#E#^(KLk+i1h$28f'KAh-Pc^$_Mf,2Dg$3-_:15c~(5T_$UPa,9DS+JZP*D9T+YF_$KKX*bEX*dL^$<9c'8>f&98g#f5Z+RBc)YNg%iea<1=h39WK$CS_$E^J#IW^#J^I*3.K':VV(J-T)1G]0:&]':Lf*H9^+38j+4<j*;^f#Hef",
    },
  ],
  drums: [
  ],
};
