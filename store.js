// Guarda e sincroniza os dados.
// Dois modos com a mesma "forma":
//  - Firebase: os dados ficam na nuvem e aparecem nos dois telemóveis.
//  - Demonstração: os dados ficam só neste aparelho (para experimentar).

import { firebaseConfig } from './firebase-config.js';

export async function createStore() {
  if (firebaseConfig && firebaseConfig.apiKey) return createFirebaseStore(firebaseConfig);
  return createDemoStore();
}

/* ───────────────────────── FIREBASE ───────────────────────── */

async function createFirebaseStore(config) {
  const { initializeApp } = await import('./lib/firebase/firebase-app.js');
  const A = await import('./lib/firebase/firebase-auth.js');
  const F = await import('./lib/firebase/firebase-firestore.js');

  const app = initializeApp(config);
  const auth = A.getAuth(app);
  auth.languageCode = 'pt';
  let db;
  try {
    db = F.initializeFirestore(app, {
      localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() })
    });
  } catch (e) {
    db = F.initializeFirestore(app, {});
  }

  const list = (snap) => snap.docs.map(d => ({ id: d.id, ...d.data() }));

  return {
    mode: 'firebase',
    onAuth(cb) { return A.onAuthStateChanged(auth, u => cb(u ? { uid: u.uid, email: u.email } : null)); },
    signIn(email, pass) { return A.signInWithEmailAndPassword(auth, email, pass); },
    resetPassword(email) { return A.sendPasswordResetEmail(auth, email); },
    signOut() { return A.signOut(auth); },

    async getMember(uid) {
      const s = await F.getDoc(F.doc(db, 'members', uid));
      return s.exists() ? s.data().who : null;
    },
    setMember(uid, who) { return F.setDoc(F.doc(db, 'members', uid), { who, since: Date.now() }); },

    watchTasks(cb, onErr) {
      return F.onSnapshot(F.collection(db, 'tasks'), s => cb(list(s)), onErr);
    },
    async addTask(data) { const r = await F.addDoc(F.collection(db, 'tasks'), data); return r.id; },
    updateTask(id, patch) { return F.updateDoc(F.doc(db, 'tasks', id), patch); },
    deleteTask(id) { return F.deleteDoc(F.doc(db, 'tasks', id)); },

    watchMessages(cb, onErr) {
      const q = F.query(F.collection(db, 'messages'), F.orderBy('createdAt'), F.limitToLast(300));
      return F.onSnapshot(q, s => cb(list(s)), onErr);
    },
    async addMessage(data) { const r = await F.addDoc(F.collection(db, 'messages'), data); return r.id; },
    deleteMessage(id) { return F.deleteDoc(F.doc(db, 'messages', id)); },

    watchProfiles(cb) {
      return F.onSnapshot(F.collection(db, 'profiles'), s => {
        const out = {};
        s.docs.forEach(d => { out[d.id] = d.data(); });
        cb(out);
      }, () => {});
    },
    setPhoto(who, photo) { return F.setDoc(F.doc(db, 'profiles', who), { photo, updatedAt: Date.now() }, { merge: true }); }
  };
}

/* ─────────────────────── DEMONSTRAÇÃO ─────────────────────── */

function createDemoStore() {
  const KEY = 'cb-demo-v1';
  let mem = null;
  const ls = (() => { try { const t = '__t'; localStorage.setItem(t, t); localStorage.removeItem(t); return localStorage; } catch (e) { return null; } })();

  function load() {
    if (mem) return mem;
    try { mem = ls && JSON.parse(ls.getItem(KEY)); } catch (e) { mem = null; }
    if (!mem) mem = seed();
    return mem;
  }
  function save() { try { ls && ls.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* sem espaço: fica em memória */ } }

  const subs = { tasks: [], messages: [], profiles: [] };
  const emit = (k) => {
    const d = load();
    const v = k === 'profiles' ? { ...d.profiles } : d[k].map(x => ({ ...x }));
    subs[k].forEach(cb => cb(v));
  };
  const watch = (k) => (cb) => { subs[k].push(cb); setTimeout(() => emit(k), 0); return () => { subs[k] = subs[k].filter(f => f !== cb); }; };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

  const user = { uid: 'demo', email: 'demo@couple.balance' };

  return {
    mode: 'demo',
    onAuth(cb) { setTimeout(() => cb(user), 0); return () => {}; },
    async signIn() {},
    async resetPassword() {},
    async signOut() {},

    async getMember() { return load().me || 'mike'; },
    async setMember(_u, who) { load().me = who; save(); },

    watchTasks: watch('tasks'),
    async addTask(data) { const id = uid(); load().tasks.push({ id, ...data }); save(); emit('tasks'); return id; },
    async updateTask(id, patch) { const t = load().tasks.find(x => x.id === id); if (t) Object.assign(t, patch); save(); emit('tasks'); },
    async deleteTask(id) { const d = load(); d.tasks = d.tasks.filter(x => x.id !== id); save(); emit('tasks'); },

    watchMessages: watch('messages'),
    async addMessage(data) { const id = uid(); load().messages.push({ id, ...data }); save(); emit('messages'); return id; },
    async deleteMessage(id) { const d = load(); d.messages = d.messages.filter(x => x.id !== id); save(); emit('messages'); },

    watchProfiles: watch('profiles'),
    async setPhoto(who, photo) { const d = load(); d.profiles[who] = { photo }; save(); emit('profiles'); }
  };
}

function seed() {
  const day = 86400000;
  const now = Date.now();
  const iso = (offset) => { const d = new Date(now + offset * day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const t = (who, title, kind, dueOff, extra = {}) => ({
    id: Math.random().toString(36).slice(2, 10), who, title, kind,
    due: dueOff === null ? '' : iso(dueOff), remind: '', repeat: '', note: '',
    done: false, createdAt: now - 3 * day, createdBy: who, ...extra
  });
  const doneT = (who, title, kind, ago, extra = {}) => ({
    ...t(who, title, kind, null, extra), done: true, doneAt: now - ago * day - 3600000, doneBy: who
  });
  return {
    me: 'mike',
    profiles: { ana: { photo: 'img/ana.jpg' }, mike: { photo: 'img/mike.jpg' } },
    tasks: [
      t('ana', 'Pagar a renda', 'Burocracia', 14, { repeat: 'monthly', remind: '3' }),
      t('ana', 'Marcar revisão do carro', 'Burocracia', 4, { remind: '1' }),
      t('ana', 'Lavar a roupa escura', 'Casa', 0),
      t('ana', 'Comprar prendas de Natal', 'Casa', 5),
      t('mike', 'Levar o lixo', 'Casa', 0, { repeat: 'weekly' }),
      t('mike', 'Renovar seguro da casa', 'Burocracia', 12, { remind: '7', note: 'Pedir 2 orçamentos antes' }),
      doneT('mike', 'Pagar a luz', 'Burocracia', 1, { repeat: 'monthly' }),
      doneT('ana', 'Aspirar a sala', 'Casa', 1),
      doneT('mike', 'Fazer as compras da semana', 'Casa', 3),
      doneT('ana', 'Enviar papéis ao contabilista', 'Burocracia', 3)
    ],
    messages: [
      { id: 'm1', from: 'ana', type: 'text', text: 'Mike, consegues tratar do seguro da casa esta semana?', createdAt: now - 2 * 3600000 },
      { id: 'm2', from: 'mike', type: 'text', text: 'Combinado! Trato disso amanhã de manhã.', createdAt: now - 1.9 * 3600000 }
    ]
  };
}
