// Runs before app.js: the install dialog must not cover the first screen.
// neu.js offers the installation after the first remembered stand instead.
try{
  if(!sessionStorage.getItem('dorf-install-offer')){sessionStorage.setItem('dorf-install-offer','seen');window.NEU_INSTALL_MARK=true}
}catch{}
