const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// Register
router.post('/register', async (req, res) => {
  const { email, password, phone, company_name } = req.body;
  
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    
    const userResult = await pool.query(
      'INSERT INTO users (email, password_hash, phone, company_name) VALUES ($1, $2, $3, $4) RETURNING id',
      [email, hashedPassword, phone, company_name]
    );
    
    const userId = userResult.rows[0].id;
    
    await pool.query(
      'INSERT INTO subscriptions (user_id, status) VALUES ($1, $2)',
      [userId, 'blocked']
    );
    
    res.status(201).json({ message: 'Compte créé, en attente d\'activation' });
  } catch (error) {
    if (error.code === '23505') {
      return res.status(400).json({ error: 'Cet email est déjà utilisé' });
    }
    res.status(400).json({ error: error.message });
  }
});

// Login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }
    
    const user = result.rows[0];
    const validPassword = await bcrypt.compare(password, user.password_hash);
    
    if (!validPassword) {
      return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
    }
    
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '30d' }
    );
    
    res.json({ token, user: { id: user.id, email: user.email } });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get current user + subscription status
router.get('/me', authMiddleware, async (req, res) => {
  try {
    const userResult = await pool.query(
      'SELECT u.id, u.email, u.phone, u.company_name, s.status, s.start_date, s.end_date FROM users u LEFT JOIN subscriptions s ON u.id = s.user_id WHERE u.id = $1',
      [req.userId]
    );
    
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'Utilisateur non trouvé' });
    }
    
    const user = userResult.rows[0];
    
    // Vérifier si l'abonnement est expiré
    if (user.end_date && new Date(user.end_date) < new Date()) {
      await pool.query('UPDATE subscriptions SET status = $1 WHERE user_id = $2', ['blocked', req.userId]);
      user.status = 'blocked';
    }
    
    res.json({ user });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
