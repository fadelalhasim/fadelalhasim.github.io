// Everything personal lives here. Edit this file to update the site.
// Add jobs or freelance work to the experience list as you go.
export const DATA = {
  name: 'Fadel Aladdin Alhashim',
  short: 'Fadel Alhashim',
  nameAr: 'فضل علاء الدين الهشيم',
  domain: 'fadelalhasheem.dev',
  photo: 'avatar_portrait.jpg',
  face: '', // photo for the backup 3D head; left empty so the real photo stays private
  role: 'Full Stack Web & Flutter Mobile Developer',
  tagline: 'I turn ideas into web and mobile apps.',
  location: 'Gaza, Palestine',
  email: 'fadelalhasheem@gmail.com',
  links: {
    github: 'https://github.com/fadelalhasim',
  },
  intro:
    'I am a full stack web developer and Flutter mobile developer from Gaza, Palestine. I take an idea from a rough sketch to a working product: the interface, the backend behind it, and the mobile app in your pocket.',
  about: [
    'On the web I build both sides: fast, responsive interfaces and the APIs and databases that power them.',
    'On mobile I build with Flutter, so one codebase ships to both iOS and Android and still feels native on each.',
  ],
  facts: [
    ['Name in Arabic', 'فضل علاء الدين الهشيم'],
    ['Based in', 'Gaza, Palestine'],
    ['Focus', 'Full stack web, Flutter apps'],
    ['Platforms', 'Web, iOS, Android'],
    ['Working style', 'Remote, open to freelance'],
  ],
  stack: [
    { group: 'Frontend', items: ['HTML & CSS', 'JavaScript', 'TypeScript', 'React', 'Vite', 'Canvas', 'Three.js'] },
    { group: 'Backend', items: ['Node.js', 'Fastify', 'REST APIs', 'SQLite', 'JWT auth', 'Payments'] },
    { group: 'Mobile', items: ['Flutter', 'Dart', 'Flame', 'React Native', 'Expo', 'iOS', 'Android'] },
    { group: 'Tools', items: ['Git', 'GitHub', 'Vitest', 'Automated tests'] },
  ],
  projects: [
    {
      title: 'Etlala', kind: 'mobile', label: 'Mobile app + server + admin', year: '2026',
      summary: 'An outfit styling app. The user enters their skin tone, body shape, height, weight, occasion and budget, and gets a complete look with direct shopping links. Arabic and English, in-app purchases, and an admin dashboard for stores and products.',
      stack: ['React Native', 'Expo', 'Node.js', 'Fastify', 'SQLite', 'React'], hue: ['#f1e6d8', '#8a2a45'],
      url: 'https://github.com/fadelalhasim/Etlala',
      shot: 'shots/etlala.jpg',
    },
    {
      title: 'Crown Cascade', kind: 'mobile', label: 'Game · Web + Flutter', year: '2026',
      summary: 'An original match-3 puzzle game built twice: once for the web in TypeScript with Canvas art and Web Audio sound, and once in Flutter with Flame. Boosters, obstacles, 20 levels, lives, a restoration map and a balancing bot.',
      stack: ['Flutter', 'Flame', 'Dart', 'TypeScript', 'Canvas', 'Vite'], hue: ['#ffd36b', '#9ee8ff'],
      url: 'https://github.com/fadelalhasim/crown-cascade',
      shot: 'shots/crown-cascade.jpg',
    },
  ],
  experience: [
    { when: 'Now', role: 'Full Stack & Flutter Developer', org: 'Independent', text: 'Building full stack products end to end: Etlala, a styling app with its own server and admin dashboard, and Crown Cascade, a match-3 game for the web and Flutter.' },
  ],
};
