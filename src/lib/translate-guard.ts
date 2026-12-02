/**
 * Browser translators (Chrome's automatic one above all) replace the page's text nodes with
 * <font> elements behind React's back. React then removes or inserts next to a node that is no
 * longer where it left it, throws, and the whole page is replaced by "This page couldn't load":
 * guests reading a translated page could not finish a booking (Dec 2026). Runs inline before
 * React: such a move is ignored, or done at the end of the parent, instead of crashing.
 */
export function translateGuardScript(): string {
  return `(function(){try{
var p=Node.prototype,rm=p.removeChild,ins=p.insertBefore;
p.removeChild=function(c){if(c&&c.parentNode!==this){if(c.parentNode)rm.call(c.parentNode,c);return c;}return rm.call(this,c);};
p.insertBefore=function(n,r){if(r&&r.parentNode!==this)return ins.call(this,n,null);return ins.call(this,n,r);};
}catch(e){}})();`;
}
