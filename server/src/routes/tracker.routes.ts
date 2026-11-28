import { Router, Request } from 'express';
import { StoreService } from '../services/store.service.js';
import { AuthService } from '../services/auth.service.js';
import { UserAccount } from '../types.js';

export const trackerRouter = Router();

function getReqUser(req: Request): UserAccount | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.split(' ')[1];
  return AuthService.verifyToken(token);
}

trackerRouter.get('/', (req, res) => {
  try {
    const user = getReqUser(req);
    const applications = StoreService.getApplicationsForUser(user);
    res.json({ success: true, count: applications.length, applications });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

trackerRouter.post('/', (req, res) => {
  try {
    const user = getReqUser(req);
    const { jobId, jobTitle, company, directApplyUrl, status, type, salary, notes, coldEmailSent } = req.body;
    if (!jobTitle || !company) {
      return res.status(400).json({ success: false, error: 'jobTitle and company are required' });
    }

    const application = StoreService.addApplicationForUser({
      jobId: jobId || 'manual_' + Date.now(),
      jobTitle,
      company,
      directApplyUrl: directApplyUrl || '#',
      status: status || 'applied',
      appliedDate: new Date().toLocaleDateString(),
      type: type || 'full-time',
      salary: salary || '',
      notes: notes || 'Applied via direct career link',
      coldEmailSent: !!coldEmailSent
    }, user);

    res.json({ success: true, application });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

trackerRouter.put('/:id', (req, res) => {
  try {
    const user = getReqUser(req);
    const { id } = req.params;
    const updated = StoreService.updateApplicationForUser(id, req.body, user);
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Application not found or unauthorized' });
    }
    res.json({ success: true, application: updated });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

trackerRouter.delete('/:id', (req, res) => {
  try {
    const user = getReqUser(req);
    const { id } = req.params;
    const deleted = StoreService.deleteApplicationForUser(id, user);
    res.json({ success: true, deleted });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});
