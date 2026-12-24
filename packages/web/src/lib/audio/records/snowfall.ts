import type { Score } from "../record.ts";

export const SNOWFALL: Score = {
  bpm: 160,
  beatsPerBar: 3,
  bars: 44,
  width: 1.8,
  gain: 0.65,
  parts: [
    {
      instrument: {
        attack: 0.0031,
        release: 0.11,
        tail: 0.18,
        damping: 0.17,
        octaves: [
          { decay: 0.4, partials: [1, 0.1, 0.041, 0.044, 0.02, 0.021, 0.014, 0.0002, 0.0064] },
          { decay: 0.4, partials: [1, 0.1, 0.041, 0.044, 0.02, 0.021, 0.014, 0.0002, 0.0064] },
          { decay: 0.14, partials: [0.6, 1, 0.11, 0.11, 0.052, 0.059, 0.039, 0.00023, 0.017] },
          { decay: 0.41, partials: [1, 0.68, 0.16, 0.18, 0.032, 0.13, 0.046, 0.00029, 0.024] },
          { decay: 0.77, partials: [1, 0.07, 0.079, 0.0063, 0.0019, 0.0042, 0.0008, 0.0002, 0.00032] },
          { decay: 0.52, partials: [1, 0.042, 0.0023, 0.0013, 0.0002, 0.0002, 0.0002, 0.0002, 0.0002] },
          { decay: 2.8, partials: [1, 0.0058, 0.00084, 0.0011, 0.0002, 0.0002, 0.0002, 0.0002, 0.0002] },
          { decay: 2.8, partials: [1, 0.0058, 0.00084, 0.0011, 0.0002, 0.0002, 0.0002, 0.0002, 0.0002] },
        ],
        knock: [[0.044, 0.2], [0.1, 0.078], [0.29, 0.031], [0.1, 0.22], [0.035, 0.02], [0.0036, 0.022], [0.00056, 0.0039], [0.00064, 0.0038]],
      },
      notes:
        "#HYA#[ZH,TYR%YlI#fic._bV$KlK#Ol>#WlI#klh$RXE#dLi#hig%0If,YlG/[l>$K`O$dF`%09d,YaF/HlA.Y]F-_`V%Ol@$KlO#RlF#WlM#dWc#kMi$[lD.YXH-hll$KgM#RF=$kli%08_,YQI/Hl@8_lT%Ol@#Wl?$8<U#<^^#KlH#]VJ#iQg$RiE$0?]8K5=$fMg#hhi%dQn$0]m-YTE.[fN%HlB#TlX8_EJ#iRg$Ol?#Wd=$<U`#KiG#RlI#]iQ%kcl'hlj3D@`#O0>$RlG(05`6HgA-fbe%YlE-_bS$[jE$KlH#Ol?#dZf#klo%1>d#RlI-YlG.K2>#[lC'0Df+YaG1HYA#T_S.Y]H#fUf/KlH#_XT$Ol@#RiH#WlL#[iD#khf$dYi#hjf%09a,YXD/RhE#dLh$[?<%0;b+YQE/Hl?8_ZS%Wl>$<a^#Ol?#]WI#iOg$KlG9O>?$RaJ#fVn#hdf#kll.YSD/[_J$HZ?:_[T$Ol?#Wl?#]bK#iTk$<]`#KlH$8=X#R^D$kTj$08W7O3?%3Af9<Ug#YXC#ah^$PlN%D]C7dli$KlJ#_QQ$HlA#OlA#Wi?&04_7Hk>#KTM$VlI&0Fg1RUg(PlO#TlC#]lU$alN%DlD8OlB$HlA#KlH#VOC#_TR1Ylj-hSf$OlF#Wk<&0De6fK_$<Ja$YVB%D]B8Wl>#_VT$;Fb#HlA#KlO#OlA'0Ah6Hl>#KlM#[QE'0Fi6akV%TiC%DlC5klj%1Ch#dlf$HlC#KlH#OlE#_TR;OlC#hSh%1Jn%HAF%ac^5<Pi#fOb$YWB%DhC7dlj%HlB#OlA#Wl?#_RQ$KlO%09c6Hl>#VlG%KlL&0bl6PlS#TiF#]lX$alR&DcE8Hl@#KlK#OlC#VOF#_RR#dli5Ylh(Hl>#Wl@%KQN%1=a7PgK#fNc$YVB$al]%DlD8KZH#Ol@$HlF#Wi=#_US'0<b6Hl?#VRC(0ej5a`V$]cV$TlF$DlD$P_R8KjI#OlE#_TS$1Bl#HlA9KRL$Hl@&OjK6fle$<Rc#VlX$YP?#`RX%CRI#OlH5klm&_dX%;A^#KZH#WjA#dXh$Ml@$HlH$0Ce4TfP&Vl?$Hj?:TiD&OjC$CQI7HlA$DQj#gUa$JjD#MjB8HcB#dLb$WiC$JhE#MSL9TcG#a?H&CSH#OlD8gjg$jTk$MfB#VlF%JdD$H`G7W[C$dK`#gie$HZA$JbG8SlJ#`lN%OlC#[l]$0Ce#CRI7d_f%GlI#MaC$JlK%VlM6gge$GcI#JlI:TlI$ahb$;F`9VPC%8=^$7Ea9dKZ$W^C#kFh8hN`$[j@5JiUQ[#_-Hl@-fed$YfG-kZf$Ol@#[lC$KlI#WlL#_hU$RiD#dld$0?e#hlg,YdF.DCa#O1<%KPL#[l@&0Id,YcB1HlA&TlW)f]j$Y^F%Vlf+_ZT%Ol>$KlI#RlB#WlK#klf$hlg$1=d-YYG-K#;$[lD%dLe$0Bf-YRG.Hl@9_lS$<Y^#]WI#iRh$86R#KlH#Ol?#Wh>%RlF8K;>#fUf$hhg%1Cc#OPe,YUF0Hl@'TlX$acj5_YS$<Rb#KlG#]jP#iTg$86R#Ol@#RlH#Wd?#kdg'0.V7RlI$OBA(/7f4[lO$Hl@.YfE-fbd$_bS$Ol?#[lF$1De#KlH#dWc#hlh&RlH+YdE-DBb#[lC$K4=/YbF08Wg#HY?/Y_G$fXf._`T$KlH#OlA#RcH#WlK#dPn#kjg$[Y>/YZH-O8<$R`F#hdf$dOd$0Yk-YTD0HlA$ahl6_ZS$iUl#kck$<S_#Ol>#Wa=#]WI$KlG$88Q6<Ee$fTg%7Wf#RVH$0^m$O>@,YVI/HY>9_]S$iXm$<Wa#Ol?#Wl@#]lK$87Q#KlG#RQE#kVh:<Mf#DCb#hUg$OlB#RND'0;b6alb#fZg$<Ib#YWA&D[B6kQh$_XV$;D`#KlM$1Bc#Hl@#OlA#Wi<8dik$Hl>#VlF$KlK%;Eb%0Tm6PlM#T`D$RP`#]lV#alN&DlD8Hl@#KlG#Ol@#VMB#dlf$_TR9<]i%OlG#TWK#Wi;#hXh'0<a6YVA#fVf&DlB7_lX%KlN#Wl=$Hl?#Ol@%04_7KlM$Hl=#[J?&0hk6TUA$alU&DlB7kll$1Al#HlA#KlJ#_SR#dld%OlC8Hl>%KRM9PlH$YU?$al]#fO[&DlC7KlG#_US#kQe$;@]#Ol@#Wl<$1Dd%HlF6Hl=$VhF9<Qe%TiC#]lV#alR&DbC7dda$VMB$Hl?#KlJ#Ol@#_QP9Hl?$KQM#Wl?%0=_7YU?$]gV#fZh$PgO%DaC8kSj$KhG$_SQ$HhE#Ol@#Wi=9Hl=$VlM(/em5PiO#a`T$TlG%DlB8Hl@#OlD#_TQ#dVd%KbG:Hk@#OkI$1Ag8f``$YP?#`SX%8Ph#CRH%OlJ5kjk%_UR$KfJ#WlB$Ml@#dWd$HlG%04^5VlD$Hf=#KON$jGh&:Fh8TjB#ake$8H_$CRI#OkA8VlH#eCf$HlA#JiB#Ml@#gTa9=Tm#He?$WiC#dJZ$JgC#gIc:7CU#TbC$CTH&OlD6VlE#jUl$gl`$HU@#MeA%JlI8kLh$1Db#Jl@#MbF#WYB#[lS#dM_$al`$HaO9SlK#`lM%0Xk$CRI#OlC5dfg%j^k$GlI$ZlV$JlI#MlK#ViL7MWI$0On#JlF#glh$GcI9TeI#aec%M[Q$;=]9T;E#cQi$VaR9kGi$W^F#dMa%7@b7hZm&[IA",
    },
    {
      instrument: {
        attack: 0.006,
        release: 0.045,
        tail: 0.26,
        damping: 0.0005,
        octaves: [
          { decay: 0.2, partials: [1, 0.14, 0.14, 0.13, 0.26, 0.36, 0.022, 0.012, 0.0063, 0.0041, 0.0081, 0.0095, 0.15, 0.0087] },
          { decay: 0.2, partials: [1, 0.14, 0.14, 0.13, 0.26, 0.36, 0.022, 0.012, 0.0063, 0.0041, 0.0081, 0.0095, 0.15, 0.0087] },
          { decay: 0.1, partials: [1, 0.48, 0.37, 0.25, 0.9, 0.97, 0.05, 0.026, 0.014, 0.0091, 0.018, 0.021, 0.22, 0.02] },
          { decay: 0.36, partials: [1, 0.11, 0.066, 0.042, 0.094, 0.25, 0.01, 0.0051, 0.0029, 0.0018, 0.0036, 0.0043, 0.014, 0.0046] },
          { decay: 0.41, partials: [1, 0.078, 0.038, 0.024, 0.065, 0.17, 0.007, 0.0034, 0.002, 0.0012, 0.0024, 0.0029, 0.0072, 0.0032] },
          { decay: 0.028, partials: [1, 0.021, 0.0084, 0.0051, 0.011, 0.015, 0.0018, 0.00083, 0.00049, 0.0003, 0.00059, 0.00071, 0.0018, 0.00081] },
          { decay: 0.65, partials: [1, 0.015, 0.0055, 0.0032, 0.0066, 0.0078, 0.0012, 0.00057, 0.00033, 0.0002, 0.0004, 0.00048, 0.0012, 0.00055] },
          { decay: 0.65, partials: [1, 0.015, 0.0055, 0.0032, 0.0066, 0.0078, 0.0012, 0.00057, 0.00033, 0.0002, 0.0004, 0.00048, 0.0012, 0.00055] },
        ],
        knock: [[0.13, 0.26], [0.26, 0.25], [1.1, 0.26], [1.1, 0.026], [0.11, 0.14], [0.01, 0.15], [0.0043, 0.11], [0.0035, 0.0038]],
      },
      notes:
        "8D>^%7`Z<C<[$7@W7E%[>7MZ&0Ac6D<]$7aZT7FU9D>a$7]]0>7e/eO`<7HX%0D`67f]R7dY<7h[#D;[/RXl0eHb0;3e/7CW:7]ZHY#g/7FW#8Kn%0B^7DAg$7U]%2;cQD:^%7QY9DCk$7I];7Ha<7GX7<?n&7FU%3Ci97EZ4RLn*7FW4R^d,7GW87H_,O&g2=<d%7FZ:7BX;7E]._Ig17A]+T#b47C[97G`/O#j)@.k*7FX:7HW%3El97FZ;7FW8<=d%7T[>/Ck._ld/7IW:7HX:7H[<7B]/T#e.7F]:7Rb;E>e'7GY:7HX:7H[;7EX8E?g&1Ee%7a_87K[=7EZ;1Ih%7FZ77P^%8=[8d_^$7Ie$1Fh8D>b%7C`$1Ik9@@i%7Pe#8A`;8=e=0Cj98Yo~&DBd%7BV:7]Y=8`c;7AT97dY$D>b<8:^<7HZ$0A^6D@f$7gZ=eNb$8=c:7HV9<<i#DBh$7e^&2Fj7E5c:DAb$7dZ<7aZ'0BcE;1b,D=_%7NZ&0Ef77[Y;E4`$eRb<7Y[%0B^6D?d$7W]/<:aG7Q[&0B^97G[;78^;7FW5R]g)7EU;7C[;7DU3RZh-7GY97Ca(clb87DW87DX0fEl/7AZ;7CX<7AYR7HX<7FW+fIn37AZ4Yie*7CV9;8^$7FX97;]1_lc/;7_%7[]8=1Z%7EU:7@Y;7D[*T#c-RJm+7CZ:7?[;;>f$7HX;7EV;7D[:7DY8E=a&1Gf$7D[:8=X9eHa$7G[>7CX6<Ag'7CZ#8?^$1>c6dfa%7F_$1@g9D>b$7Gb8C:f&8^g$7Re:cQh$7Fg#8Ek;0Ck<8`k-j$j",
    },
  ],
  drums: [
  ],
};
