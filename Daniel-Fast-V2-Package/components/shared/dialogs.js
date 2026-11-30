function show(h){$('#modal').innerHTML=h;if(!$('#modal').open)$('#modal').showModal()}
function dismiss(){$('#modal').close()}
function go(t){tab=t;render();$('#feedback').textContent='';window.scrollTo(0,0)}
function apply(s){persist();dismiss();render();$('#feedback').textContent=s}
function design(){show('<small>V2 · interactive design study</small><h2>Five product references</h2><p><b>Zero</b> · Manage the running session from Today.</p><p><b>MyFitnessPal</b> · Reuse a saved entry from History.</p><p><b>BodyFast</b> · Preview a schedule before committing.</p><p><b>Fastic</b> · Give the daily check-in one clear action.</p><p><b>Cronometer</b> · Show recent activity in a compact chart.</p><p>Original interface with sample sessions. Device notifications are simulated.</p><button class="wide dark" onclick="dismiss()">Done</button>')}
