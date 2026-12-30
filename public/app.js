const form=document.querySelector('#deploy'), statusEl=document.querySelector('#status'), result=document.querySelector('#result'), button=form.querySelector('button');
form.addEventListener('submit',async e=>{
 e.preventDefault(); button.disabled=true; result.hidden=true; statusEl.textContent='Sedang deploy, tunggu...';
 try{const data=new FormData(form); const r=await fetch('/api/deploy',{method:'POST',headers:{'X-Pecel-Key':document.querySelector('#key').value},body:data}); const body=await r.json(); if(!r.ok) throw new Error(body.error||'Deploy gagal'); statusEl.textContent='Berhasil: '+body.url; result.href=body.url; result.hidden=false;}catch(err){statusEl.textContent=err.message;}finally{button.disabled=false;}
});