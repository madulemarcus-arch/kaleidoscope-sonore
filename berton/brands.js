// The three versions of the app. One code base: each version only differs by what is declared here.
// To change a logo, replace logo-<id>.svg (or .png for Kisaala) and icon-<id>-180/192/512.png (same names, same sizes).
// `modules` lists the screens of the version; app.js ignores ids it does not know yet.
window.BRANDS = {
  kisaala: {
    id: 'kisaala', name: 'Kisaala Meet', short: 'Kisaala', tagline: 'Le parlement · la parole',
    welcome: 'Bienvenue dans le parlement.', main: '#2f2a6b', accent: '#e0a526', soft: '#eeedf9',
    logo: 'logo-kisaala.png', icon: 'icon-kisaala-180.png', manifest: 'manifest-kisaala.webmanifest', modules: ['chat', 'conf']
  },
  bosenga: {
    id: 'bosenga', name: 'Bosenga Family Meet', short: 'Bosenga', tagline: 'Entre frères et en famille',
    welcome: 'Bienvenue dans la famille.', main: '#1b2f66', accent: '#f26a1b', soft: '#eef1f9',
    logo: 'logo-bosenga.png', icon: 'icon-bosenga-180.png', manifest: 'manifest-bosenga.webmanifest', modules: ['chat', 'conf']
  },
  construction: {
    id: 'construction', name: 'Kisaala Construction', short: 'Construction', tagline: 'Le travail professionnel',
    welcome: 'Bienvenue dans l’équipe.', main: '#1f3a5f', accent: '#e8731a', soft: '#e8eef6',
    logo: 'logo-construction.svg', icon: 'icon-construction-180.png', manifest: 'manifest-construction.webmanifest', modules: ['chat', 'conf']
  }
};
