import 'express-async-errors';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';

// Routes
import authRoutes from './routes/auth.js';
import userRoutes from './routes/users.js';
import adminRoutes from './routes/admin.js';
import { scheduleReminders } from './ilm/reminders.js';
import associationRoutes from './routes/associations.js';
import assessmentRoundRoutes from './routes/assessmentRounds.js';
import assessmentRoutes from './routes/assessments.js';
import uploadRoutes from './routes/uploads.js';
import actionPlanRoutes from './routes/actionPlans.js';
import reportRoutes from './routes/reports.js';
import notificationRoutes from './routes/notifications.js';
import dashboardRoutes from './routes/dashboard.js';
import canvasRoutes from './routes/canvas.js';
import evidenceRoutes from './routes/evidence.js';
import { diagnosisRouter, rulesRouter } from './routes/diagnoses.js';
import { instrumentPayload } from './ilm/instrument.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

// Static uploads (local storage)
app.use('/uploads', express.static('uploads'));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/associations', associationRoutes);
app.use('/api/assessment-rounds', assessmentRoundRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/action-plans', actionPlanRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/canvas', canvasRoutes);
app.use('/api/evidence', evidenceRoutes);
app.use('/api/diagnoses', diagnosisRouter);
app.use('/api/diagnosis-rules', rulesRouter);
app.use('/api/admin', adminRoutes);
// GY-ILM instrument (tables, indicators, bands, Canvas content) — single source of truth
app.get('/api/instrument', (req, res) => res.json({ success: true, data: instrumentPayload() }));

app.get('/api/health', (req, res) => res.json({ status: 'ok', timestamp: new Date() }));

// Error handler (must be last)
app.use(errorHandler);

app.listen(PORT, () => {
  scheduleReminders();
  console.log(`ILDP API running on http://localhost:${PORT}`);
});

export default app;
