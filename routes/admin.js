const express = require('express');
const pool = require('../config/db');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();

// Liste de tous les utilisateurs
router.get('/users', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT u.id, u.email, u.phone, u.company_name, u.created_at, s.status, s.start_date, s.end_date FROM users u LEFT JOIN subscriptions s ON u.id = s.user_id ORDER BY u.created_at DESC'
    );
    
    res.json({ users: result.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Activer un utilisateur (30 jours)
router.put('/users/:id/activate', authMiddleware, async (req, res) => {
  const { id } = req.params;
  
  try {
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + 30);
    
    await pool.query(
      'UPDATE subscriptions SET status = $1, start_date = $2, end_date = $3, updated_at = NOW() WHERE user_id = $4',
      ['active', startDate, endDate, id]
    );
    
    res.json({ message: 'Utilisateur activé pour 30 jours' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bloquer un utilisateur
router.put('/users/:id/block', authMiddleware, async (req, res) => {
  const { id } = req.params;
  
  try {
    await pool.query(
      'UPDATE subscriptions SET status = $1, updated_at = NOW() WHERE user_id = $2',
      ['blocked', id]
    );
    
    res.json({ message: 'Utilisateur bloqué' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Prolonger l'abonnement (+30 jours)
router.put('/users/:id/extend', authMiddleware, async (req, res) => {
  const { id } = req.params;
  
  try {
    const result = await pool.query('SELECT end_date FROM subscriptions WHERE user_id = $1', [id]);
    
    let newEndDate = new Date();
    if (result.rows[0] && result.rows[0].end_date && new Date(result.rows[0].end_date) > new Date()) {
      newEndDate = new Date(result.rows[0].end_date);
    }
    newEndDate.setDate(newEndDate.getDate() + 30);
    
    await pool.query(
      'UPDATE subscriptions SET end_date = $1, status = $2, updated_at = NOW() WHERE user_id = $3',
      [newEndDate, 'active', id]
    );
    
    res.json({ message: 'Abonnement prolongé de 30 jours' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
