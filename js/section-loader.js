(async function loadAdminSections(){
  const sectionIds = ['dashboard','buses','studentsReport','daily','monthly','holidays','adminControls'];
  const host = document.getElementById('adminSectionsHost');
  try {
    const fragments = await Promise.all(sectionIds.map(id => fetch(`sections/${id}.html`).then(r => { if(!r.ok) throw new Error(`Could not load ${id}.html`); return r.text(); })));
    host.innerHTML = fragments.join('\n');
    const scripts = [
      'js/sections/core.js',
      'js/sections/dashboard.js',
      'js/sections/buses.js',
      'js/sections/studentsReport.js',
      'js/sections/daily.js',
      'js/sections/monthly.js',
      'js/sections/holidays.js',
      'js/sections/adminControls.js',
      'js/bootstrap.js'
    ];
    for (const src of scripts) {
      await new Promise((resolve,reject) => {
        const s=document.createElement('script'); s.src=src;
        s.onload=resolve; s.onerror=()=>reject(new Error(`Could not load ${src}`));
        document.body.appendChild(s);
      });
    }
  } catch (error) {
    console.error(error);
    host.innerHTML = `<div class="notice">Section files could not be loaded. Run this project through a local web server (not file://) and check the folder structure.</div>`;
  }
})();
