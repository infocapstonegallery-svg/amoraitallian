(function(){
var root=document.getElementById("root");
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function api(u,m,b){return fetch(u,{method:m||"GET",headers:{"Content-Type":"application/json"},body:b?JSON.stringify(b):undefined}).then(function(r){return r.json().then(function(j){if(!r.ok)throw j;return j})})}
function login(msg){root.innerHTML='<form id="login"><h2>Amora Admin</h2><label>Password<input type="password" id="pw" autofocus></label><button class="btn">Sign in</button><p>'+esc(msg||"")+'</p></form>';
 document.getElementById("login").onsubmit=function(e){e.preventDefault();api("/api/admin/login","POST",{password:document.getElementById("pw").value}).then(load).catch(function(x){login(x.error)})}}
function load(){api("/api/admin/data").then(draw).catch(function(){login()})}
function draw(d){
 var s=d.settings;
 root.innerHTML='<div class="adm"><h1>Admin</h1><h2>Bookings</h2><div class="ox"><table><tr><th>#</th><th>Date</th><th>Time</th><th>Guests</th><th>Guest</th><th>Contact</th><th>Notes</th><th>Status</th><th></th></tr>'+
 d.bookings.map(function(b){return'<tr><td>'+b.id+'</td><td>'+esc(b.date)+'</td><td>'+esc(b.time)+'</td><td>'+esc(b.guests)+'</td><td>'+esc(b.first+" "+b.last)+'<br>'+esc(b.occasion)+'</td><td>'+esc(b.phone)+'<br>'+esc(b.email)+'</td><td>'+esc(b.notes)+'</td><td>'+b.status+'</td><td><button data-b="'+b.id+'" data-s="confirmed">Confirm</button> <button data-b="'+b.id+'" data-s="cancelled">Cancel</button></td></tr>'}).join("")+'</table></div>'+
 '<h2>Menu</h2><table><tr><th>Item</th><th>Price</th><th>Available</th><th></th></tr>'+d.menu.map(function(m){return'<tr><td>'+esc(m.name)+'</td><td><input type="number" step="0.1" value="'+m.price+'" id="p'+m.id+'"></td><td><input type="checkbox" id="a'+m.id+'"'+(m.available?" checked":"")+'></td><td><button data-m="'+m.id+'">Save</button></td></tr>'}).join("")+'</table>'+
 '<h2>Business details</h2><form id="st">'+Object.keys(s).map(function(k){return'<label>'+k+'<input name="'+k+'" value="'+esc(s[k])+'"></label>'}).join("")+'<button class="btn">Save details</button></form></div>';
 root.querySelectorAll("[data-b]").forEach(function(x){x.onclick=function(){api("/api/admin/bookings/"+x.dataset.b,"PATCH",{status:x.dataset.s}).then(load)}});
 root.querySelectorAll("[data-m]").forEach(function(x){x.onclick=function(){var i=x.dataset.m;api("/api/admin/menu/"+i,"PATCH",{price:document.getElementById("p"+i).value,available:document.getElementById("a"+i).checked}).then(function(){x.textContent="Saved"})}});
 document.getElementById("st").onsubmit=function(e){e.preventDefault();api("/api/admin/settings","PUT",Object.fromEntries(new FormData(e.target))).then(function(){alert("Saved")})}}
load();
})();
