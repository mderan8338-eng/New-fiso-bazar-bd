import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  signOut,
} from 'firebase/auth';
import {
  collection, deleteDoc, doc, getDoc, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc,
} from 'firebase/firestore';
import { Home as HomeIcon, Search as SearchIcon, PlusCircle, MessageCircle, User, LogOut } from 'lucide-react';
import { auth, db, ADMIN_EMAIL, firebaseConfigured } from './firebase';
import LiquidNavbar from './LiquidNavbar';

const EMPTY_PRODUCT = { name: '', price: '', category: '', image: '', description: '' };

// ---------- Data hooks ----------

function useAuth() {
  const [user, setUser] = useState(undefined); // undefined = still loading
  useEffect(() => {
    if (!auth) { setUser(null); return; }
    return onAuthStateChanged(auth, setUser);
  }, []);
  return user;
}

// Live listener, started only after login (Firestore rejects reads from signed-out users).
// Any admin change appears for every customer without a refresh.
function useProducts(user) {
  const [products, setProducts] = useState([]);
  const [error, setError] = useState('');
  const uid = user?.uid;
  useEffect(() => {
    if (!db || !uid) { setProducts([]); return; }
    return onSnapshot(
      query(collection(db, 'products'), orderBy('createdAt', 'desc')),
      (snap) => { setError(''); setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() }))); },
      (err) => setError(err.message)
    );
  }, [uid]);
  return { products, error };
}

function SetupNeeded() {
  return (
    <div className="dark-bg">
      <div className="glass auth-card">
        <h1>Setup needed</h1>
        <p className="muted">Firebase is not configured yet. Create a file named <strong>.env</strong> in the project folder, copy the lines from <strong>.env.example</strong>, fill in your values, then restart <strong>npm run dev</strong>.</p>
      </div>
    </div>
  );
}

// ---------- Auth ----------

function friendlyError(code) {
  return (
    {
      'auth/invalid-credential': 'Wrong email or password.',
      'auth/invalid-email': 'Enter a valid email address.',
      'auth/email-already-in-use': 'This email already has an account.',
      'auth/weak-password': 'Password must be at least 6 characters.',
    }[code] || 'Something went wrong. Please try again.'
  );
}

function Login() {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'signin') {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await sendEmailVerification(cred.user);
      }
    } catch (err) {
      setError(friendlyError(err.code));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="glass auth-card" onSubmit={submit}>
      <h1>{mode === 'signin' ? 'Welcome Back' : 'Create Account'}</h1>
      <p className="muted">Enter your email and password to continue</p>

      <label htmlFor="email">Email Address</label>
      <input id="email" type="email" required value={email}
        onChange={(e) => setEmail(e.target.value)} placeholder="name@domain.com" autoComplete="email" />

      <label htmlFor="password">Password</label>
      <input id="password" type="password" required value={password}
        onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
        autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} />

      {error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}

      <button className="btn-primary" disabled={busy}>
        {busy ? 'Please wait…' : mode === 'signin' ? 'Sign In →' : 'Sign Up →'}
      </button>

      <p className="muted center" style={{ marginTop: 18 }}>
        {mode === 'signin' ? "Don't have an account? " : 'Already have an account? '}
        <span className="link" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>
          {mode === 'signin' ? 'Sign Up' : 'Sign In'}
        </span>
      </p>
    </form>
  );
}

// ---------- Shop pages ----------

function ProductGrid({ title, items, empty }) {
  return (
    <section>
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <div className="grid">
          {items.map((p) => (
            <motion.article key={p.id} layout className="glass product" whileHover={{ y: -5 }}>
              <div className="img">
                {p.image ? <img src={p.image} alt={p.name} /> : <span>No image</span>}
              </div>
              <div className="row">
                <div>
                  <p className="muted small">{p.category}</p>
                  <strong>{p.name}</strong>
                </div>
                <span className="price">৳{p.price}</span>
              </div>
            </motion.article>
          ))}
        </div>
      )}
    </section>
  );
}

function AdminProducts({ products }) {
  const [form, setForm] = useState(EMPTY_PRODUCT);
  const [editId, setEditId] = useState(null);
  const [msg, setMsg] = useState('');

  const field = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  function startEdit(p) {
    setEditId(p.id);
    setForm({
      name: p.name || '',
      price: String(p.price ?? ''),
      category: p.category || '',
      image: p.image || '',
      description: p.description || '',
    });
    setMsg('');
  }

  async function save(e) {
    e.preventDefault();
    const data = {
      name: form.name.trim(),
      price: Number(form.price),
      category: form.category.trim(),
      image: form.image.trim(),
      description: form.description.trim(),
    };
    if (!data.name || !(data.price > 0)) {
      setMsg('Name and a price above 0 are required.');
      return;
    }
    try {
      if (editId) {
        await updateDoc(doc(db, 'products', editId), { ...data, updatedAt: serverTimestamp() });
        setMsg('Product updated. Customers see it instantly.');
      } else {
        await setDoc(doc(collection(db, 'products')), {
          ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        setMsg('Product published. Customers see it instantly.');
      }
      setForm(EMPTY_PRODUCT);
      setEditId(null);
    } catch (err) {
      setMsg(err.message);
    }
  }

  async function remove(id) {
    if (window.confirm('Delete this product for all customers?')) {
      await deleteDoc(doc(db, 'products', id));
    }
  }

  return (
    <section>
      <h2>{editId ? 'Edit Product' : 'Add Product'} <span className="badge">Admin</span></h2>
      <form className="glass card admin-form" onSubmit={save}>
        <label>Product name</label>
        <input value={form.name} onChange={field('name')} required />
        <label>Price (৳)</label>
        <input type="number" min="1" value={form.price} onChange={field('price')} required />
        <label>Category</label>
        <input value={form.category} onChange={field('category')} />
        <label>Image URL</label>
        <input value={form.image} onChange={field('image')} placeholder="https://…" />
        <label>Description</label>
        <textarea value={form.description} onChange={field('description')} />
        {msg && <p className="muted" style={{ marginTop: 10 }}>{msg}</p>}
        <button className="btn-primary">{editId ? 'Save Changes' : 'Publish Product'}</button>
        {editId && (
          <button type="button" className="btn-ghost" onClick={() => { setEditId(null); setForm(EMPTY_PRODUCT); }}>
            Cancel edit
          </button>
        )}
      </form>

      <h2>Manage products</h2>
      <div className="item-list">
        {products.map((p) => (
          <div key={p.id} className="glass">
            <span><strong>{p.name}</strong> <span className="muted">৳{p.price}</span></span>
            <span>
              <button className="btn-small" onClick={() => startEdit(p)}>Edit</button>
              <button className="btn-small danger" onClick={() => remove(p.id)}>Delete</button>
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function Profile({ user, isAdmin }) {
  const [profile, setProfile] = useState(null);
  const [number, setNumber] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    getDoc(doc(db, 'users', user.uid)).then((s) => setProfile(s.exists() ? s.data() : {}));
  }, [user.uid]);

  async function saveNumber(e) {
    e.preventDefault();
    const clean = number.replace(/[\s-]/g, '');
    if (!/^\+?\d{10,15}$/.test(clean)) {
      setErr('Enter a valid WhatsApp number, e.g. +8801XXXXXXXXX');
      return;
    }
    setSaving(true);
    setErr('');
    try {
      await setDoc(doc(db, 'users', user.uid),
        { whatsapp: clean, email: user.email, updatedAt: serverTimestamp() }, { merge: true });
      setProfile((p) => ({ ...p, whatsapp: clean }));
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <p className="muted">Loading…</p>;

  // First visit: ask for WhatsApp number before showing the profile.
  if (!profile.whatsapp) {
    return (
      <form className="glass card" onSubmit={saveNumber}>
        <h2>One quick step</h2>
        <p className="muted">Enter your WhatsApp number so we can reach you about your orders.</p>
        <label className="small muted" htmlFor="wa" style={{ display: 'block', margin: '14px 0 6px' }}>WhatsApp number</label>
        <input id="wa" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="+8801XXXXXXXXX" required />
        {err && <p className="error" style={{ marginTop: 10 }}>{err}</p>}
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save number'}</button>
      </form>
    );
  }

  return (
    <div>
      <div className="glass card center">
        <div className="avatar">{(user.email || '?')[0].toUpperCase()}</div>
        <strong>{user.email}</strong>
        {isAdmin && <span className="badge">Admin</span>}
      </div>
      <div className="center">
        <button className="btn-ghost" onClick={() => signOut(auth)}><LogOut size={18} /> Sign out</button>
      </div>
      <p className="muted whatsapp">WhatsApp: {profile.whatsapp}</p>
    </div>
  );
}

// ---------- App shell ----------

export default function App() {
  const user = useAuth();
  const { products, error: productsError } = useProducts(user);
  const [tab, setTab] = useState('home');
  const [q, setQ] = useState('');

  if (!firebaseConfigured) return <SetupNeeded />;

  if (user === undefined) {
    return <div className="dark-bg center-screen"><p className="muted">Loading…</p></div>;
  }
  if (!user) {
    return <div className="dark-bg"><Login /></div>;
  }

  // Admin needs the exact admin email AND a verified address. Rules enforce the same check.
  const isAdmin = user.email === ADMIN_EMAIL && user.emailVerified;

  const navItems = [
    { key: 'home', label: 'Home', icon: HomeIcon },
    { key: 'search', label: 'Search', icon: SearchIcon },
    ...(isAdmin ? [{ key: 'add', label: 'Add', icon: PlusCircle }] : []),
    { key: 'messages', label: 'Messages', icon: MessageCircle },
    { key: 'profile', label: 'Profile', icon: User },
  ];

  const term = q.trim().toLowerCase();
  const results = products.filter(
    (p) => p.name?.toLowerCase().includes(term) || p.category?.toLowerCase().includes(term)
  );

  return (
    <div className="app">
      <header className="brand glass"><span>F</span> Fiso Bazar BD</header>

      <main className="page">
        {productsError && (
          <p className="error glass card">Could not load products: {productsError}. Check that Firestore is created and the rules are published.</p>
        )}
        {tab === 'home' && (
          <ProductGrid title="New Arrivals" items={products} empty="No products yet. Check back soon." />
        )}
        {tab === 'search' && (
          <>
            <input className="search" placeholder="Search products…" value={q} onChange={(e) => setQ(e.target.value)} />
            <ProductGrid title="Results" items={term ? results : []} empty={term ? 'No matching products.' : 'Type to search.'} />
          </>
        )}
        {tab === 'add' && isAdmin && <AdminProducts products={products} />}
        {tab === 'messages' && (
          <div className="glass card center"><p className="muted">No messages yet.</p></div>
        )}
        {tab === 'profile' && <Profile user={user} isAdmin={isAdmin} />}
      </main>

      <LiquidNavbar items={navItems} active={tab} onChange={setTab} />
    </div>
  );
}
