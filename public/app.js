(function(){
var h=document.querySelector("header"),n=document.getElementById("nav"),b=document.getElementById("burger"),home=document.body.classList.contains("home");
b.onclick=function(){var o=n.classList.toggle("open");b.setAttribute("aria-expanded",o)};
function sc(){h.classList.toggle("solid",!home||scrollY>40)}sc();addEventListener("scroll",sc,{passive:true});
document.querySelectorAll(".tabs button").forEach(function(t){
 function show(c){document.querySelectorAll(".tabs button").forEach(function(x){x.classList.toggle("on",x===t)});document.querySelectorAll(".menu .item").forEach(function(i){i.hidden=i.dataset.c!==c})}
 t.onclick=function(){show(t.dataset.c)};if(t.classList.contains("on"))show(t.dataset.c)});
var f=document.getElementById("bk");
if(f){var d=f.elements.date,t=new Date();d.min=new Date(t-t.getTimezoneOffset()*6e4).toISOString().slice(0,10);
 f.onsubmit=function(e){e.preventDefault();var o=document.getElementById("out"),btn=f.querySelector("button");btn.disabled=true;
  fetch("/api/bookings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(f)))})
  .then(function(r){return r.json().then(function(j){return[r.ok,j]})}).then(function(a){o.hidden=false;
   if(a[0]){o.textContent="Thank you. Your request has been received and we will confirm shortly. It is not a confirmed booking until we reply.";f.reset()}else o.textContent=a[1].error||"Something went wrong."})
  .catch(function(){o.hidden=false;o.textContent="Network error. Please call us instead."}).then(function(){btn.disabled=false})}}
})();
