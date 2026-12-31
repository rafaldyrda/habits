// Polish-speaking visitors go to the Polish page, unless they chose English.
try {
  if (/[?&]lang=en/.test(location.search)) sessionStorage.setItem('lang', 'en');
  else if (sessionStorage.getItem('lang') !== 'en' && (navigator.language || '').toLowerCase().startsWith('pl')) location.replace('pl/' + location.hash);
} catch (error) { /* stay on this page */ }
