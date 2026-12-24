import type { Score } from "../record.ts";

export const BOSSA_CAFE: Score = {
  bpm: 86.015,
  beatsPerBar: 4,
  bars: 30,
  width: 0.6,
  gain: 0.66,
  parts: [
    {
      instrument: {
        attack: 0.0083,
        release: 0.0095,
        tail: 0.057,
        damping: 0.0005,
        octaves: [
          { decay: 0.048, partials: [1, 0.02, 0.0086, 0.0038, 0.0071, 0.00063, 0.021, 0.00098, 0.00086, 0.0011, 0.0054, 0.0002, 0.0021, 0.0014] },
          { decay: 2.1, partials: [1, 0.041, 0.018, 0.0073, 0.018, 0.0011, 0.024, 0.0018, 0.0015, 0.0019, 0.0089, 0.00035, 0.0046, 0.0023] },
          { decay: 0.47, partials: [1, 0.078, 0.075, 0.036, 0.1, 0.003, 0.064, 0.0045, 0.004, 0.0037, 0.02, 0.00091, 0.01, 0.0054] },
          { decay: 2.9, partials: [1, 0.067, 0.16, 0.034, 0.18, 0.0027, 0.047, 0.0039, 0.004, 0.0039, 0.01, 0.00083, 0.0046, 0.0033] },
          { decay: 77, partials: [1, 0.048, 0.11, 0.018, 0.094, 0.0016, 0.017, 0.0022, 0.0024, 0.0025, 0.0052, 0.00048, 0.0023, 0.0017] },
          { decay: 0.36, partials: [1, 0.032, 0.072, 0.012, 0.043, 0.0011, 0.011, 0.0015, 0.0016, 0.0017, 0.0035, 0.00032, 0.0015, 0.0011] },
          { decay: 0.36, partials: [1, 0.032, 0.072, 0.012, 0.043, 0.0011, 0.011, 0.0015, 0.0016, 0.0017, 0.0035, 0.00032, 0.0015, 0.0011] },
          { decay: 0.36, partials: [1, 0.032, 0.072, 0.012, 0.043, 0.0011, 0.011, 0.0015, 0.0016, 0.0017, 0.0035, 0.00032, 0.0015, 0.0011] },
        ],
        knock: [[0.23, 0.052], [0.088, 0.041], [0.06, 0.028], [0.032, 0.034], [0.016, 0.056], [0.0018, 0.032], [0.0012, 0.027], [0.00076, 0.0038]],
      },
      notes:
        "#/VR#;B7'/H;6(5W#6H@#<3Y6/P@/*-I$/HD'/DI06LB668J&9A^$*7M#-@S$1L=$=YM9(.r%8UR33<V$2.@#6WB$*UV#=YS&6OE,6SG$*QW4;=j$*M?8;HD%/M?)/DA/6b^(6G@+2;`,.SP$/P@1/EE(*dg.6MC$=<b$?RY-0]k*6;S(1M>#=WK;8JK(1I`$8EH..3O$6W?#=NK$*XU/*Uo5*N?(B>N#FEV4/L@%;FC*/GD36G?#9+B4.QG&/OE./HB-(@`*6MD%?TU71N?$*<R$(0G#=LI0+^k18OI-?VV(,8N#6W?/2)A)*#G)6@L'*M?'=2Y.6BK)68Q(;GC$/J>)/IH'3`_*6_b)6GB4.OM%/NA.*0E$/HG56LC56@W',>I#9@b$1LC#=WM'1IC5'dj(8HJ%/0V06O?,97P%03R%6GF36MC%*O>4=dc(3Yd%/H?)/HD./<G$6KS',1G$6GH4.QG$/PA1/GD46LE9-Os#9@f$1L?:+3U#8KI)0Ib*?WV(/1N$=NK$*>S#6LA.*bW%6SG+6FH+*D?+*JD)*FO&?5U$6:L)/A>4/NB#83]$.CC4+0T-/Fk%;?n$.@>&/AX(+,J+/MZ$.LA962e+<7c$1A:#8#K4;3W$1L:&+%_33]g$(7f$81b,+A?#6AE&*Vi)9,j-*W;#6OFA/@?+5#I+60U%/I=,'Bf#5Df+*'M);RQ)/@<*66g$**I,.LJ#/N@$;ATA0BI#1R?#;.K481[$=JW&1K?'1Ma;*@<#6?G*00^#1.c-6PE$*P<(<.c&*MN'*#Q&=_`(*JK#FU`+-CZ$;:G$/?=2-Nb%/I<;;SP).BE#/@?+5&M-.MO#/K=@-DU#;5b#<4W$1A<4;2S&1J=6(/T#*/S,6AF$*@<.?3_)6OC$*O<8*>K&68I&0*Z+95[.6Fj)<4a152f);KV#NaY)?dY*DH_394k0DD](NY[*@EU+DOS'GMX6SQbD=:c&6a^@/L:#;GA86IR(*7W1.QG%/@?'/LK+/I>1/BV'6LB&=9`$<5g16?N(1M<#=YH3+[n-8IG2/4N$6W?#=PJ$*IR)6@]'05T'6GD2)UF#*NB$:=i#BdV(*KE069H'4EZ%/L;#;FA96Y]5-ST#/P>4/FE16MB:*:Z$(0O#1M<94;T'8NM.89D#?VT':4R$,6K#6W>$*HV)6KD&95S8*GB'*KD+6FI-/OJ$;GA&/J<06_l'6;b(6F>3-GI$.NO#/OA0/HA#?Ga56LA/0;b&6EU**:M$1M<$=XM<8IE)4;c,,XX$6R>#=OM$?OV,9:Q%*Ed$6TA-*.e'0DX%*N@#6MF<3>[#;HG$/K;//ES$?[[(6Z^(*/M$6G@&*0V-/.Z%-N]$;Ke%,2?#/O>,8.Q%?H_%/HB./Bd*6LB)?Kf20NS#1M=%=HG98PG*8EP)8<F(/8S$6W@#=[S#?WX$*UU,/6_$:2]&6SC/*KX%/3P&*K=**@R(*Bk(*#](2#J%;GD0?EW'6JU&:9c(6>T3PN`$?OV.N_[%?T].6N])6DQ*BK]3=ZN$1If-I[^)D:Y0=WM#@>K#SNk%G9X#NCS.=NK#?OV.6Bc16JV*?Lh8.GI$/L;46KX&:8[%(5T#93X%6GA196]$85S$-S]%/O<,;@f$81Z&/HQ#?NX36MA:1M=$+2F#0KS#=WI.1:I0*/R#NJQ$DIR$8IL36W<%=RO#?PT,-4P#03I&*#F#6SD.?O`(6BC$*L;36=M",
    },
    {
      instrument: {
        attack: 0.0024,
        release: 0.013,
        tail: 0.39,
        damping: 0.0005,
        octaves: [
          { decay: 1.7, partials: [1, 0.3, 0.11, 0.12, 0.055, 0.093, 0.11, 0.015, 0.01, 0.0094, 0.023, 0.0056, 0.11, 0.0039] },
          { decay: 0.17, partials: [1, 0.24, 0.088, 0.08, 0.049, 0.062, 0.1, 0.012, 0.0081, 0.0075, 0.016, 0.0045, 0.08, 0.0031] },
          { decay: 0.2, partials: [1, 0.16, 0.06, 0.056, 0.085, 0.026, 0.071, 0.0075, 0.0051, 0.0047, 0.0073, 0.0028, 0.014, 0.0019] },
          { decay: 0.22, partials: [1, 0.93, 0.54, 0.14, 0.18, 0.12, 0.088, 0.025, 0.014, 0.016, 0.037, 0.0081, 0.015, 0.0051] },
          { decay: 0.24, partials: [1, 0.023, 0.009, 0.0031, 0.0021, 0.0025, 0.00042, 0.00061, 0.00038, 0.00035, 0.00041, 0.0002, 0.00027, 0.0002] },
          { decay: 0.13, partials: [1, 0.034, 0.0077, 0.0033, 0.0023, 0.0025, 0.00048, 0.00071, 0.00045, 0.0004, 0.00048, 0.00022, 0.00031, 0.0002] },
          { decay: 0.095, partials: [1, 0.043, 0.0073, 0.0035, 0.0024, 0.0025, 0.00052, 0.00076, 0.00048, 0.00043, 0.00052, 0.00024, 0.00033, 0.0002] },
          { decay: 0.15, partials: [1, 0.05, 0.0078, 0.0037, 0.0026, 0.0027, 0.00056, 0.00082, 0.00052, 0.00047, 0.00056, 0.00026, 0.00036, 0.0002] },
        ],
        knock: [[0.27, 0.12], [0.42, 0.12], [0.45, 0.15], [0.26, 0.2], [0.097, 0.18], [0.023, 0.1], [0.0046, 0.22], [0.0026, 0.015]],
      },
      notes:
        "$Z=Y-K[S%FCR$BdT#D`]$]W`$bQi%XF`$3#R'2ZR#:Y^'Z#U&F<S&IOV,;SM#DdW#P_N-4dX&DHK,K#Q$Rcd'gDe$9I[$(`j$BLN(WVR)fIb%NEb%3#[+4YZ$LaX%@L[(aOX#gdm(SPN$GMQ'1#S)7^O#:?R$Kdq(0d`$fX^$@bI$=dN#G:U$-db,+RQ#XRZ$=YQ(BHQ(+Mf$2/K$BdL#cS`$FQN(33a((AY#R.V'2T^#UdQ&@dS(FGP(@d[(fYZ(>da#E9b&3HQ(Ddo)K]S$FDP$DdY#Pda$]Ye$IVT&Xd]&:RY$4aT%B[N)F;R'IPU%<Mr$0Te%8dc$X_L$e`[$ISR%;HM-,.M$D^N'KTX%*dl)BOQ'5YO)WIQ%DUT(0]n#SVW$`Pa&W]e&U`Y$iY`(@aS)aLS(GEO#IVQ$LZR&+Xi),Wg$4]P#7WO%aJ](IVT#`VT$=RO#@QL'k@a%?SU'3>P$+QS&S?Q+,d[#2:M%==L#FQN$Y[N*/9X$9[f%=&P&8Ue#Pdh%/HZ$@IS)_OU$RYR'@0T'6WY%[[]&Edk'3XR$>dc'Dd`)PdY%Db[#YGW&X#N.*#P&F:U#Y@_'I8T&B4`$8IZ%:KW$I>I$GB]$;Ij#DWW$_P])3S_%5b[%IOM$D]O&BDV,D$P(55L#XCe$+Hf(WIT%DWW$pNb%fJb'NKY'?.Z'9<W%@VQ/GCO(DJR&@dX&-7N#9KO(`ST$=MR$@dO#IYO$G;L,0ZW#XZ[#_YX$R]T%=Mf%6OP*4XX$fP]$B_J#F]N#Y_X,?dS*80O$@IX)FNR#k;e)N]X%bK_&N=m#fU`&EPa&.VQ$4TW$>d_.K^V$FDR#IKY#Pd^$Dc[$]]b%XS^(7:M+FFY$6?O&IEV(99V%-UU#GDa#IPK%;H`#D_U&4Y]&5d](I=K$D^M*3$W'BRT&9Lr%*So$(*L$IKc$3FY%:Df&DSR(SGX(bLc%UY]'4aV+aLV$DO_'SSQ$I_T#LZU(D#V(,]f#5^W#9XU#:XW#@ba'DMS&L=Q#]>Z#`VW$=[M#@TT$G9T$pTf%kMc%?XU'*dZ#27O#_]^#iLe$,YZ#NdP*B^U&2D^$,de$FSL#YS^%BdK.6>R(@?Q*FHP'@<[)cLY(4OV$GLa%;FV-K_T$PdY$ISY#YFY$D^a&W]Y%5WU(9/O#B[P*F;U&INX&/Fb%9DW';JL#D[W$==^'6d`'3]^%DXN$IHN%,7b)Z^Q*2[[$5_N$:=]%INU)6NS%DPS'1dc&(Sh&6;]&-OU-DQW%LEP%GNO#IVS%E_j$W[`(@VZ%7aP$4dW%PKR(@YH$3dY#=:N*,Zd$3dU%+JP#XR](NJS'UZO%3dP%=EM#YTR$FTO(B>T,0dW$+RS$XG_'BIO(cb_+?5f#fW_&E3a+FDh0BBi#KLqBKDl=KFm.7#p.`)c,W#g,M=b~'-Nd%;R[45Gk#AQi(SEf)F,^,][f)m'h(8/Z#B2b/dJh$i;i)4ds$*#k,7#X#M>e*1#^$WHj)ZZX(=Jb+WIc'`Ab3BAb%ZF_-O#b%BU`0X=e(iEjG;Q]#IMo#NK`)L5n.AAc*;Sd5P=d(IUf$-AZ#;;s$NLY,'dn'8?j(`Q_$65d(WU_'-Dk+aMY$DFU%g@d&GMS'0ZO&@]p*+<r&`Ld%pSh%kQ`)I`l&gKZ$`NZ'BM[#CHc/?3W,RMZ&LA_)FWS)21k(cO`&1#Z86Ff.fIb%oLk$FGd*gZf&SAe*KTm5U#^$6Jh#RPl)C]l&B6f']Hf,4#f)<:g%LCj#X<e)WHb.L:g$ASb*WFc(dLk$pCo*Idk(LGc#XRe%nHf%C[f.O8e*4[i%6a`(X`d'iDi&cIk'N]^'I<]'E^e'-VR#>`])@aX(K^Q$PdZ$DdZ#FBP$ILS$]Vf&W]^$B]P(6GL)F=U$3<`#D]^$2Xd%IUR$YCr%1T^%X_L&ISJ$DdP$;HU(7ba%*We'D^K#ION'/>U+BSO&Eak$'dp#4dU#?SP'RES'DVR'SZU&I[`$0Re%(ao$W^]$i_Z(=YV&@^S(5da#DRQ%7ch%LRN$GMR#ZUV$IVN*6b_%7PL'PMS%`TR%=OM#@cN#IVT&kRc&?XT&0CZ$3MQ$+KP#BUN)B`M'UaK$.di%FRL#IU`#f>V$=?K#o;i'WJb%/]d$6BR(INW&0]]$)U[$@dM(FHN'@dX#]Yd)6VW$[B]&EZf'LYl$3>N&Ddl+/9k#YNS$DcZ#oFa%IdS*:?V$5dL#<Pf$*dX)oIg$6BL#F;S&Id]%1U]%8<Z':ZU#GO_#I<I$D`Y$;MS*3XX$5dX%ITM#n6k$D^J.R#O(XRd$5RL&I9S'6<U$DUZ)2[c%NTW$'dj&6G]&<J^$0QT$@_T-LUN$SUl$IdO$GCO'1#S$U#T'-:N$98N%TTb(=QK#@LI$G<N,3VS$Xa[$=LK(=In'.db$37L%FJL$*>V#Y]L)6CX(?SX$I^W&)NQ#1]U)FKM&Wbg#_S`&@KZ)6JZ#?6X(QFU$3d^-3d]$'do%_Va$/RR$?ZZ#DB]$]V^%RIX$?<W'c#P**.S%DRa$?<]#]U_%Id`&/dc);KL#??R#DLW#IVY(/*]'4d_%ISN$DKW$PdN+)5g%B.V(+#O$RN[#XCe$Za_&I]g%WZW$?K`)NJ_'3#d+=XY%PU_)7dj&@CS$GE^$bSh'1EZ(9NU$:ZW#TMl(YT]$G>W#P>T$=OP#@?P#fH`,XZi%2LS#_MT$*dX&FQa%'dd)/5Q$+QV#BdI*0[_&eSr&3HW&BcM.N]_'=Ze#F?k)>dk&E5f$3>W$WUX)SFo']X[#_VR$IVl$D?Y$?[X,4<P$+>V#:5R)D>W%]``$?WZ$IOZ+P_L$?TZ#D>S*S;n%4[Z%;BP#W<W$IFU$P]Q+F#U&fDd#iBm(56O#DZj&IMm&W_V(fJj%BL_$bFh,0NY$DT^(1@g'6Xc&LNR$GGa#SQZ#`Cc$@M[(L#a'4^`#7[T&TC]'=OT#@JQ$G<Y#XVj#fG^-3=T$+SR%FKa+3WT&IYZ#PHV'@H]&?5c&KGV*XOe&IJW*Ndb'b#c*66c(ZdX+WOY%PdY#]WZ(RZQ'k^h#nHc$gdW+6Ah#RET%?TZ#DS`+WX^&?Of#D<R#ISR,W]V&DLS#ISr#fRa$?TS-RKY)BMT)Nc]#WVd+BJb$b[h%_8i%]Wj)DU[&U$k&ZRb'LPS$SS^$GPa$@XT/8GZ&PPU#`]U$IQM-_RT&B_U$FY])=Ja%UaY&BdQ(?D](?<Y(;9f$XNd&6JU$?L_,BDc$b#a*P[r)ZdW#gdl+8dh%'df$I[S$?WS#DBX'6KW'kNc%3.I+6AQ#D<[%IVW%P[Y'3Z_%ISK$?MU#D=S'G;l(;@N&DLR#IQS$?NV.63Y(5WX#9-U#BNN$RM]*fJ]%?D_(ZV_$BH`$_Zp%]Wf(DSX)ZR^(SOW%@YZ#GEX(@<W'ZNP%7dW%KdP(=LM#@XS#G=Q#`cT.2@`#B_M#FR^%*Sh#=RP+4`b%=FG*KLW*6NV'XAg#fY]'Ud[%FHf$*H`'NF^%b<k&=8e",
    },
    {
      instrument: {
        attack: 0.0056,
        release: 0.033,
        tail: 0.11,
        damping: 0.83,
        octaves: [
          { decay: 26, partials: [0.55, 1, 0.067, 0.097, 0.061, 0.043, 0.045, 0.036, 0.015, 0.0083, 0.005, 0.0018, 0.0027, 0.005] },
          { decay: 23, partials: [1, 0.3, 0.087, 0.076, 0.055, 0.042, 0.047, 0.037, 0.014, 0.0078, 0.0046, 0.0016, 0.0025, 0.0046] },
          { decay: 2.1, partials: [1, 0.099, 0.037, 0.024, 0.013, 0.009, 0.019, 0.0058, 0.0036, 0.0024, 0.0014, 0.00054, 0.00081, 0.0014] },
          { decay: 2.1, partials: [1, 0.17, 0.06, 0.036, 0.049, 0.016, 0.03, 0.0045, 0.0043, 0.0036, 0.0023, 0.00088, 0.0013, 0.0018] },
          { decay: 2.7, partials: [1, 0.061, 0.11, 0.031, 0.023, 0.014, 0.0053, 0.0025, 0.0029, 0.0028, 0.0015, 0.00061, 0.00087, 0.00094] },
          { decay: 1.7, partials: [1, 0.12, 0.011, 0.009, 0.0026, 0.0024, 0.0016, 0.00084, 0.001, 0.00071, 0.00051, 0.00022, 0.00032, 0.00036] },
          { decay: 2.1, partials: [1, 0.022, 0.0051, 0.003, 0.0011, 0.00097, 0.0007, 0.00038, 0.00047, 0.00033, 0.00023, 0.0002, 0.0002, 0.0002] },
          { decay: 8.6, partials: [1, 0.025, 0.0054, 0.0033, 0.0012, 0.001, 0.00074, 0.0004, 0.0005, 0.00035, 0.00025, 0.0002, 0.0002, 0.0002] },
        ],
        knock: [[0.03, 0.15], [0.2, 0.12], [0.095, 0.22], [0.061, 0.11], [0.029, 0.02], [0.0093, 0.25], [0.0025, 0.19], [0.0011, 0.0033]],
      },
      notes:
        "$QFf%SKl'?`E%'Yj%K[V$IV[#NMQ#PE^#RLH#UdT#YNi#fQp%BdZ$7Vk)*D^$5JT$9Oe$?bc#BXK&UdY%?VJ#BKM$WZi#]Zk$Ddj#RE]$Kd_#P7`#_Sp$IO[)2Wf$3H`$NMM#SBg#WXg#bJf#f<_$_Hd$]WZ'?UE),Qf#IOU#KTQ#NJJ#WUT#f<a$UYR#_Jj$P]T&3#D*Rcm'3:U&BLR#RNi%IMe#ZBh'DHN#PWT$]Wh#dGc#pJm&BJT$_Fq%NEP,0NV$*7R&@LV&4>[%DPM#POO#aOe%Wcf#Y]n%LTX$SPX#ZT_$I^U$]L`&WX_'4^d$*>_$(.Q$KdU#PV_#_Zo(0dl#UdW#]Pf#`Jf#d?k$IYS$8CG#SMc#Z`h#p:k(?XV&Cdb$,dg#:Kh#EUk$KdV#_Vb#gQl$BaN#NdR#R]^#bGl%FTb+.Od#b>e$KJQ$RSA#Y_U$=FN#BdU#PFr#]Ih$FQo*BIO%'Xk*XDb$IKT'Udd$k7n$_Si'6GM/;HS#GKf$W_b$SMn#ZVF#g[e$nRg(?^F&gNH$K]^$NUP#RLJ#U`T%/Nn#nH]%(Ih%R:I'B[K#EXk$?ZJ)B@J$U^Q#ZX]$Kda#]Yo#k6n$RFb%IPZ%<Mf#fB]#m?j$1Ta%SFh$lDk$.SZ#D^_#GCg#bJe#e`s$KVV#P_P#]W]$_Hd#pVj'WdL$ddV#kPh$?TK$4^c&?SN#KTT$IN^#NEF#PaS#f9^$_Pj$BV_$GJk$WdQ%8Yk*BOR&(?_#:?['?R[#ILc#RIR(DUU#_Ec$fHe&]Xk#gGa$0]r$`Pn$NCS$bPd%']l(-?P#.Ll#<Xh#=d`$LWc%XQK#e_g$lSc%4>^%@3C$DQS#POY(SMr#ZVa$]Mc%:Ql$eMQ$DEO&XJG$@Xg$8Q`%DBK#KdX$iYn$_Sk&SJN$IVR#UdS#XNZ#ZAU%G9U#eId#p?j'@FI$?S_$bL_'NdP#]Nh#_Tb#gMf$B_L$FZf#`Ea(WOH#d[[$KNP&3Sh$kHj$RYg'6HI#?dg$RQE'(S[(8Um&@II&:<c#KJW#fKa%YFQ$o?o$RYZ#k8f$PFN$]Aa$6LY%ICW#Nd]'cQd$OER&Edr&GNe#SNj#WUg$.P^$QEc#ZdZ#g`g$NdN#bdd%@a`&?[G%K]V&'[i#FCW#REF#]^h#fNi$IH[#UdV$W]p#bd^'5Sh%B]K(X;d$NdE&1We&K_^#_Om$b`U%0Ue'ZaZ#gYd%PZT#W]d#f=d$]W]$;IT'?UD&8Wl&?NF#WIT$KSR#PSL#UdS#_Sl$g_d$Z[Z(/^n$N_I&RKc$:Fe(Z[W%BMR$IMe'6M[#WIM$ZdW#gZb$DWV#]Zh#dFf$N_J(1dg&'ck'bYX$4de$0LT#<:Y#L_j*POS#ZOK$gT_$DOO'I^V#LRX#SUZ$N:B$]Rf$WH^(7]i'KXX#ZNQ#bQ[$SUh$DHX'=MR#p?n$NQM&S:J&BdT%g]m$@CK$+Xb#_Yn%KdQ#PNa$=MS#FSh(Cda%UdW%ITR$]Hh#k7d$=AN#B_P#RYG#Y_X*_Pe-@II#X>^(B/J$cHi&REL$?D^#@dd)=Yh$N=P)W_f#Z^T$;GM$gag$QFh#SJj$nRc'?[E#gNK(NRR$IKb#RLL#UdT#W]o$ZND$*Rg#nI])'Xh&?ZH$B[L(]Yn$6?K$EXm#RGg$/Ud#KYQ#fE^%Y@O$mAk&8Ml#XSX$lDi$.O[#bJk#eB[$NMI#P`^#_Lc#pVi$;HT#]Wm'WdL$ddY#kIn$?TI(Kdd#NKO#P]M#_Pj#f6^$U`T#]S^'/=J)Rdl#kGf$BRU&9Lo%?QW#RG^$fOn$IK^$3Fs&RDT%DSV#_Cc$]Qj$fEh%0dn#gKe$SG_#`If$I@g#NFU&'Mm$bLa%iXn'+?W#E]n$0LV#LWa$@DG#X]W#lRe$eVY)DOQ&XQI$GAM#ZP['eMR$lQn&]Wg#aAc$7X]$'dm#4Zi%KdW(SAP$IYO#UdW#ZXc%bNp$WUS#dY_%@GJ%?XX$bKa%4Vc$BMU#_]e#iLs$FZh#Kd[#NdU#Pbd#gKc$=DP$`Ea$SCV&WX]$B^N#kKl$KRS#d]b&/Dn$YSU$=BM#RSB%WGI$@Qd(6@J'BFQ(@?H$:=g#fde$U^`&RGS$_?Y#k:j%6O`#PFP$]Bb%@<L#NdX%0dq&OGV$[Aa#cLg).NW$ZdY#gai$;FJ$QEk$NdH$D_j$@[[%?^F'K_Y$FEY#RMJ#U_T#oAo$IS^$bd[%B]Q#g_m$XEc$3Bh)B[L)Y>c#]Zm$6>E#Kd]$Z`]#bdp%E4`(SDe#gZi$-Vm#baX$GKe#P_W#W^l#fJh$]P`#_Ie)?UF#NGL(WJS$KSR#NdG#P]N#g_a#iJp$UdW#]Te#_Kh$BTU(8dk#D&G,N[n$4Wg#RKb#X>c#Z[P$==b#?T[(WJL%bZV#dIj#pJo$6N[#gZd%DPX#]Vk)N^R*0AO#<Xg#=WS$L_f$@DI'4<Z%NTG#ZTN#gTa%DQY$1=G$dGm%]Mb&W[a)bRZ%DBH#KZW%_Qk&`C`$IVQ#SOZ#U[Z$8DK#f>h$p4k%S:N%?We%NMK#gNg$ZUd$]Lk$-Zl#BLR#PMd$U_f#_T`$KYT#RVX$FTc&NJO%CUb%UZ`%]Jh$k8e#o:q$BPP#P@a#RSE3+Rb$@HH%U`n%BIQ$YFP#k=l%_Hh#o>m$FD_$RUr%IDX$@Gi#NCT%6AO'=9b'H6i%;>S+N#X*F8n%-Nn#;CY#KLp,GCe,+0[/;?V,93c,-dm#;CT#BAm)/Rd&KFp.7#b-M9c;1Rh&DDe07Zl%I#U)A,Y#FAf#U?p'=9j#I;i)9,Y+A;o#FQj%=^g'INb(B#a6?dc#@c`#Adk#GSc#SIj%;?Q#W>k'B6X#EFg%?_G(FMW#RGO#YDY#fBg#oGn'-Ne$CKa#H2a#NKk)?ZL%IAh&'Bj%FGh#c<o#k;o$R=J#Y9Y'<cm*GBZ#WZl'J4f$KJc#U:k%?TJ(/=^#DHP#P]N#WHQ$][h$+7i+IQm$F7k$U8j$NA^'?KN%*Qe$K@g$GEf%B1Y$DIM#PWV#WJN#dJg$]H`)4dn#N<k$*#O.@BH#LCb#X:k)D@L#WHp#aOa(SQP$GMQ#ZZe#dQm%1GP&Ade#M?f$@dc#D#A(DBJ%PMi#]Dh(*di#SRf$Z6H';Nl$?FV#@DI#MEl'CLb$LFf#XHk$@?I'UQa$N$I$_Ig%bDm&FJS#YST#k;h$RSB#cQl(?di*BIY$IOU&@JG%CK_#L>_'FFU#Y>J#_F`#fIg#k=i%RTb#cGg&=_l%@0K&1bm%I<U$N>h$E#J&SOi$-C^#GSk$ZVE%gX`#nTe%/:I%D>b$?`F'RGM$FMY#gNP&nHX$-Nh$8Eo#H4g$CJ^(IDj$?ZH)R@K#ZDV#k;n'YIQ$fHa$m<g%XMN%S?d#lFh$eAX$GC^(WRE#dcW#kPh$?TI#KIa$pUg(DHP#P[O#]Tf%WTK'WRO'GMk%;;R#BGk$Rdn(6#N%KBe$BFm$REJ#_Ec$fIj$DHJ#PWU#i9l$]I`&S[Y&`Qm(UIR$WUj#bFY#iFh(XTG$@BE#lVd$eY[(aM_$DFQ#PNU'ZO_$GMT%eEP$<Bg&M>c$@]d#XHE&SVn$1HK$D@I$]Bg$+<l#,?q&XRd#e?M$SJL#ZPa%WUL'?ET#@EG#bOb#iNi%UL['LFg#UDR#gKg(N#J#WNH#kJp$dVW$_Hg'FIS#YST#kPj$RSA'CRi#O7r*UIg$BOZ#IAZ)@IG$CJ^#_CX%fJ`%YEQ#oAp%PFL#WMb#]Bb#dVk$<Oi%@5M(OEN#[A_$I;V#cOc&E4c';>K#GGd#SHh$ZdZ#gal$NdI&DQj$?`H%3,f&YM[$FLV#f;c$RMJ(7>p#CJ_%NdG$IGj&?ZI*RLi#Z`V$g[l'<Hb#A.J%gZf$Z_X&G@Z#WIj'J3g$N]I#bbU$KTg(?SF$WIQ#gWg$P]N#]Te'G#Z&b^V#gUc&IQl%6Jq&Z[K&C]i(DHN#WIN#dIe#i:m$PWT$NTO#]H`#gOa*B7i#NRO*bWP%=bg#FSk$LC`(gVb$PUk#ZTI#]Mk#bUi(SOC&BBh$gQ`%=AX$AS`%NOL$@O_$bXm$Zch$D7J#]Eh'ZPa$NJC#`<l*?]^(@@G$C^c$NKe'B``$_Zh$UDV&DBe$Y]V#f9^$FOU#RRC#cLj'Ada*Bdb#UJe$IIZ(@IH%Cda&FGT$RHG#Y^b#_D`%cIj'N]R$bAa&I<U(SNl$3Uf$4Fc#B_T#GN`#W`g#Z^O$K^f%QAb#nTe$gUN&@ab$?[E(RLG#U`T$NWT$nIX%b>f$Xdg%B]J%ZJB&6GC#B^c'U^O$?@E%KdY#RG`$2Xh$_Yk%YCO#mAj&:Fb$SGi#lDg$eG_$bIe$P__#]W^$NPF#_Ng#p[n$;HR%WdM$dUT#kPj%?TE'?SN#GLm#KTO#bFk$5dj#P]K#f6]#iIp%Udr$WN?-BSp'?SY$:9_&REL$fLf&DVR#_Aa%BIT#p@b%]Vl#`Qg#gH_$dbl%NCN&bP_)0NZ#XSE%lVc%eUX&aN_$LCb)GMT#SRe#ZU]#]Wd%eMQ$4D^%DEH#PQ[$XPL$]Hd&@Z[$DGN#KZV%_Wl#iRl&X[g$LNk$3di#8EK#IVQ#SIM#UdT$2dl$WUH#p<f&@GH$?XY#bM]%.?^%-dm#gNc$NdQ#_S`$KdR#`Dc$FYe&WWW$kLl$dUV&_Ze%NdU#k=d$*C_#BdO#RYb#YRU,RPC(Cd`%/[k#Pdj$)Uo#8Zh#>`i%fP`'B?L#_<R#i@o$YET$PDL#dWf'6KZ#IDU'OFT#cPa*GNe#SNn$Wac#ZdX$NdH#bdc#g`e$QDb(?[D&K_V%RMH#]^l$F#;#UdW$bd]$PB`%XFg$R7E(BVI(UdS&Kd^#Z`Y$_Ok$RFb#g[o$0Xk#bdV%1Uk%gZe$NdO#S@j#kap&P^N#WWh#]__#_Qf#f<b%;M_&Z`X$?P@&8Wi&KSP#NdI#PaS#WIR$UdV#_Sk#gZe$]]e+/;N(NcK$Z[Q%b]Z$?RV$BML#RD_'WIK$Zd_#g_a#pIl$?EH#DUT$dEc*NTP)bWV%0Qb#=JL#FXn$@_X#L]c(gT^$N_M#ZTJ$DGL$WZ[&SU^%dLn+NON#bQ]$KZV%SVd$DDL&ZP`#]Kb$IYP#SBH#Ud`#`#>#fGk%p5j%2Xd'NMJ$+dh%_Ya$BJP#RWX$KdR$bG^&EQo$=IO$Cdc%UdW$.dm%RSC#k9h$]Dd$=AS#BdJ+F=Y*)NV$@IG#XEb%IKU&cOl#fXg$YEO$k;l%RQd+6Jk'E2`&WUc#gGj$GLb+3dh&K^S#N^Q#PD[#UdS$IdX$bRo%6_k%XFd(9Me%B[L)WZj$P5]#_Ol*Z]n&.N]#KdV#NXO#_Od#bJg#f<`$;KU#P9K#U[Q#]Qa,4dm%Udo#_Tk#bMk#f:^$?GT#]Ti$BTW&3#H%/Ja,*Bh#E6e':Fo*BHU$fIl0-Bb#DU`$0Ub.1DU#SRi$9am#LNS#ZPg#f:i$DNT#IXT#]R`$WX]+'?e$7]^#9Nq$KdU#PN]#TMi$DNe#a>l'SL^#`Jh$ISP#LGb#P>[$UdZ(4[f'EBi#XZr$b?i$BdQ#NdR#RMX#YTm#gQm$KdR$@Qb&6Le(]Ke#_Nk$d;n$b<_$=BO#BdP#PG_#Ua[$?Re#WRh$RMk%=*Q&0[o';Fm%3Hf#ZJh&FDf$fYp$RJd%IHU,6La.ZLk#g]l$.Pd#QJl$WUc(GC[)3cg#IVX#NWR$Kdd#PE[#UdR#bVl%fSm$RN^%XFb$BQH&9Lh,P#V%Kd`$IOm*.Sn#;KW$ITV#KVR#NXL#bRd#dQl#f<_$]M]#_Qc%UdT,?HT#KUU#f<`$DDZ#]Qb$BSK&/0L$8Tk*(Aa#*Bd%3>X$:Cg#XBf$RNc'IM_'6KX%_Go%fJn$.Tj&1Xh'];k'0Nb.1HY$ZOe#bFm$DOZ#LNW$8^n#IXS#WXa#f:h$]Qa&DMW*KdV$POZ$__g%SN^$UdV#YRh#`@Z$=OO#IPN#LRk#]Qe.-Sp$BdT#W_e#_Id#bLm$KdT#NWL#RLV,YSn$_Mg$b<b$=BL#]Hi$BdM#ROj,KG^*f7g$RKb%IJW'KEZ%FGl2GJR#QGb$WTg#`Hh#gde$S@c$dXl+K]P$IWW#UdQ#_V`#fVe$DBZ#bck$BLR#NdH#dAa&XHh%ZbV#bDS%k^r&BXK)RES$PdW$]RY&dW_$iMk)KWQ#bbV$;JR#ISW$_Of'NdM&Z^a#gb`&Kc_#_Mj$ISa#UdR#]Qd#fRo$BTV)NdI,:<q#;2d$BMO%RLf'Ncf#WVc$Z[_%fKm)b[Y*ZVY&0Am$Ibk'bW_#gci(LPU$SS`#`Cf$DLT#GPi#WXa#]X`'8HY&ZLS%N]O&DDQ'fHh$IQO#UdT#XSl#gGa.5Vq$6Tb#KdO#RSX$B_S$@Hf#PIb#W]b,ZQj$IP[$=DO#BdN#PGc#_Zj$@Ie3f[l$RKd$6Jr$IJ]8.GX#QHd#WUb$;FL#GJO#SC`$`Ef#gdi$d_k#e`m+K^K#]Rk#_Va$NdQ#Pda#RTi#UdS#fdi$d^f$bcg&RN[$BJM#XGd%ZdU#bBP$NdF#nEh%+Bn#2En#gcb%B[K(RFR#fIc$P`i#]X_$?Q`'P[Y#]Q^#dS]#iLm';LX%.KX$NdI#b__$_Mf-Kd`#f8^$UYQ#_Le&GEi$NdF&b]Y%N;N$RKd*BNT$RMo%IK^%W[^$ZYY+gWc&bVX)ZTW*g_l(9Ul#WY^$IWQ#LNR#`@d$DLS#]X`$NVM$bV[$8S])ZNU$gKj'PQ[%SK^$IZS#U`Z#fHi#gRj%8CH&KAX(_R^%FRs#RSX$KWO$Ubn,ZIl%PGb#UVX$BNL$WQe'KLZ*ZJf'BLN#RKb)FHi",
    },
  ],
  drums: [
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.01, decay: 0.16, attack: 0.001 }, { hz: 99, fromHz: 190, gain: 0.0047, decay: 0.034, attack: 0.025 }],
        noise: [
          { low: 140, high: 280, gain: 0.039, decay: 0.02, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.024, decay: 0.02, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.087, decay: 0.02, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.093, decay: 0.034, attack: 0.0005 },
          { low: 2200, high: 4400, gain: 0.088, decay: 0.034, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.048, decay: 0.02, attack: 0.0005 },
          { low: 8000, high: 14000, gain: 0.021, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "/)/?)-A.)C)C)(A()B/-A15+A')D)B)+A-)A)@))A*5*A.5(A&/?))A15)A&5,A-5)A(/C)*A,)C)C)'A&)A/*A/5'A&)D)@))A.5*A))C/+A.)C/*~~~~~~~~r&/C)'A,)@/&A&5(A.5'A%)C)A)&A+5)A&)C/,A+5'A#)@/)A,)@/&A$)=/(A-5%A&)@/'A,)A/%A&)@/'A,)B/&",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.3, decay: 0.01, attack: 0.001 }, { hz: 99, fromHz: 190, gain: 0.54, decay: 0.01, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.061, decay: 0.0025, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.042, decay: 0.0025, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.033, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.02, decay: 0.0025, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.0047, decay: 0.0025, attack: 0.0005 },
        ],
      },
      hits:
        "##5()A;05)).;(5*)6;'5,)7;)5+)1;(5+)/;'(A0-).;+5/)/;*5+)+)@5(5()0;-5/)5)>5.5*)5)=5+5))=)=515/)7;)5.)9;)51)B;-51)<;+5.)-;)5=)5;-5/)5~~[C~~~R>~~_*5>A557)@;25>ADS?5AA755`A5;57A:AAGBAB5AA2~);S;",
    },
    {
      strike: {
        modes: [{ hz: 99, fromHz: 190, gain: 0.005, decay: 0.01, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.0014, decay: 0.02, attack: 0.0049 },
          { low: 280, high: 560, gain: 0.002, decay: 0.25, attack: 0.0049 },
          { low: 560, high: 1100, gain: 0.011, decay: 0.092, attack: 0.0049 },
          { low: 1100, high: 2200, gain: 0.017, decay: 0.11, attack: 0.0049 },
          { low: 2200, high: 4400, gain: 0.028, decay: 0.086, attack: 0.0049 },
          { low: 4400, high: 8000, gain: 0.038, decay: 0.054, attack: 0.0049 },
          { low: 8000, high: 14000, gain: 0.021, decay: 0.054, attack: 0.0049 },
        ],
      },
      hits:
        "#5.&5,*+/6.)$5/1)3)(/4.'08(**+/4.($5/4((*+/3/./3)7)*/0/)/1)3),/7.)07(3*,/1/)/2)3)+/3///5)8)+/5.($6/2)3),/3/./3)8)-/2/*/1)3),/8.(05)6)+/1/)/2)2)(/2/./5)7)-/1/*/2)4)+/3/./4)7))/1/)/2)2)+/4/,/5)3)+/0/)/2)0),~~~~~~~~`1/(/2)1)+/0/%//)/))/2/*/3)0)-/0/%/1).),/4/+/5)2))/0/&/1)+)+/2/)/4)+*3.1/&/2)-)(/3/,/3).),///%/0),))/1/*/3)0)*///#/0)*),/3/(/2).)(/./%/1)-)+/1/&/3)-),$8../$/2)+),",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.14, decay: 0.01, attack: 0.02 }, { hz: 99, fromHz: 190, gain: 0.22, decay: 0.02, attack: 0.0049 }],
        noise: [
          { low: 140, high: 280, gain: 0.038, decay: 0.048, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.035, decay: 0.012, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.048, decay: 0.0025, attack: 0.0005 },
          { low: 1100, high: 2200, gain: 0.014, decay: 0.012, attack: 0.0005 },
          { low: 4400, high: 8000, gain: 0.0027, decay: 0.034, attack: 0.025 },
        ],
      },
      hits:
        ".C*7)9(A55$>53)5;85A)-(AG0$D.>6758A558AB;7;=50)7;?5<)3;752)1;15=)0;:56)3;:.A*<)-;251)4;15<)3;=5-);;353)?;85-)7;?58)1;25-)7~~~~~~~~l.5-),;*5,)/;254));/5').;./B).));,5()(;+5/)(;*)B/))(;*5()$)@5'5&)(;&/B)+)';(5$);;)/D)()-;)5#));+/B),)%;&)0/#)'",
    },
    {
      strike: {
        modes: [{ hz: 49, fromHz: 94, gain: 0.37, decay: 0.19, attack: 0.0099 }, { hz: 99, fromHz: 190, gain: 0.27, decay: 0.13, attack: 0.001 }],
        noise: [
          { low: 140, high: 280, gain: 0.032, decay: 0.13, attack: 0.0005 },
          { low: 280, high: 560, gain: 0.021, decay: 0.054, attack: 0.0005 },
          { low: 560, high: 1100, gain: 0.0085, decay: 0.061, attack: 0.0005 },
        ],
      },
      hits:
        "#'5-)1;)5*).;(5))1;,5))3;*5*)-;-5*)/;*5))1;+5,)/;&5*)2;*5.)/;(5))4;*5+)1;(5+)2;*5*)2;*5*)/;-5))0;*5*)/;*5-)/;&5*)/;+5-)1~BA5=A>gB~(AA?~)A~:>~~M$5'),;)5&)+;#5&).;'5+)/;#5')/;&5,)/;#5()1;)5))/;%5()1;(5()1;%5()0;,5()1;&5').;(5+),;$5()0;)5+),~~b;S;S>5;/:",
    },
  ],
};
