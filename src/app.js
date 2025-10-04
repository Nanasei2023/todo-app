require('dotenv').config();



const express = require('express');
const path = require('path');
const expressLayouts = require('express-ejs-layouts');
const mongoose = require('mongoose');
const requireAuth = require('./middleware/auth');
const User = require('./models/User');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const Task = require('./models/Task');


const app = express(); // 👈 define app FIRST
const PORT = process.env.PORT || 3000;

// connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('MongoDB connected'))
  .catch(err => console.error('MongoDB connection error:', err));

// enable sessions
app.use(session({
  secret: process.env.SESSION_SECRET || 'keyboard cat',
  resave: false,
  saveUninitialized: false,
  store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI }),
}));

// set up EJS + layouts
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layout');
app.use(express.urlencoded({ extended: true }));



app.use((req, res, next) => {
  res.locals.currentUser = req.session.userId || null;
  next();
});



// routes
app.get('/', (req, res) => {
  res.render('index', { title: 'My Todo App' });
});

app.get('/register', (req, res) => {
  res.render('register', { title: 'Register' });
});

app.post('/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    await User.create({ username, password });
    res.send('✅ Registration successful! You can now log in.');
  } catch (err) {
    if (err.code === 11000) {
      res.send('❌ Username already taken.');
    } else {
      res.send('❌ Error: ' + err.message);
    }
  }
});

// show login form
app.get('/login', (req, res) => {
  res.render('login', { title: 'Login', error: null });
});

// handle login form submit
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const user = await User.findOne({ username });

  if (!user) {
    return res.render('login', { title: 'Login', error: 'User not found' });
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    return res.render('login', { title: 'Login', error: 'Invalid password' });
  }

  req.session.userId = user._id; // store user id in session
  res.send('✅ Logged in successfully!');
});

app.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/login');
  });
});


app.get('/dashboard', requireAuth, (req, res) => {
  res.send('🎉 Welcome to your dashboard! You are logged in.');
});


// show all tasks
app.get('/tasks', requireAuth, async (req, res) => {
  const filter = { owner: req.session.userId };
  
  // if user chose a status in query string (?status=pending)
  if (req.query.status) {
    filter.status = req.query.status;
  } else {
    filter.status = { $ne: 'deleted' }; // show all except deleted by default
  }

  const tasks = await Task.find(filter).sort({ createdAt: -1 });
  res.render('tasks', { title: 'My Tasks', tasks, filterStatus: req.query.status || 'all' });
});


app.post('/tasks', requireAuth, async (req, res) => {
  const { title, description } = req.body;
  await Task.create({
    title,
    description,
    owner: req.session.userId
  });
  res.redirect('/tasks');
});

// mark a task as completed
app.post('/tasks/:id/complete', requireAuth, async (req, res) => {
  await Task.findOneAndUpdate(
    { _id: req.params.id, owner: req.session.userId },
    { status: 'completed' }
  );
  res.redirect('/tasks');
});

// soft-delete a task
app.post('/tasks/:id/delete', requireAuth, async (req, res) => {
  await Task.findOneAndUpdate(
    { _id: req.params.id, owner: req.session.userId },
    { status: 'deleted' }
  );
  res.redirect('/tasks');
});


app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
