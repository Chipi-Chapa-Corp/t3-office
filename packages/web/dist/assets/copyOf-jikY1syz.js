function r(i){let[t,o]=[2166136261,461845907];for(const n of i)t=Math.imul(t^n.codePointAt(0),16777619)>>>0,o=Math.imul(o^t,1540483477)>>>0;return t.toString(36)+o.toString(36)}export{r as c};
