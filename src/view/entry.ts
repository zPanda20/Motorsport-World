const params = new URLSearchParams(location.search);
if (params.has('stock')) document.title = 'Motorsport World · Gen 4 stock cars';
else if (params.has('lmp1')) document.title = 'Motorsport World · LMP1 + GTE';
else if (params.has('mixed')) document.title = 'Motorsport World · LMP900 + GT1';
else if (params.has('lmp900')) document.title = 'Motorsport World · LMP900 race trial';
// The alpha's own address opens the career without ?career.
if (params.has('career') || import.meta.env.VITE_ALPHA === '1' && !location.search) void import('./career/open.ts');
else if (params.has('m0')) void import('./main.ts');
else if (params.has('overlap') && !params.has('view')) void import('./overlap.ts');
else if (params.has('overlap') || params.get('world') === 'race' || params.get('open') === 'race' || params.get('stock') === 'race' || params.get('mixed') === 'race' || params.get('lmp1') === 'race' || params.get('lmp900') === 'race' || params.get('m6') === 'race' || params.has('watch') || params.has('m1') || params.has('m2')) {
  void import('./race.ts').catch(err => {
    document.body.textContent = String(err) + ' ';
    const link = document.createElement('a');
    link.textContent = 'Return to championship';
    link.href = params.has('stock') ? '?stock=setup' : params.has('lmp1') ? '?lmp1' : params.has('mixed') ? '?mixed' : params.has('lmp900') ? '?lmp900' : params.has('overlap') ? '?overlap' : params.has('m4') ? '?m4' :
      params.has('watch') && !params.has('m5') ? '?m3' : location.pathname;
    document.body.append(link);
    console.error(err);
  });
} else void import('./season.ts');
