import { Router } from 'express';
import { z } from 'zod';
import { formError } from '../lib/http.js';
import { mailConfig, sendContactMail } from '../lib/mail.js';

/** Public contact form: POST /api/contact (JSON). CSRF and the rate limit are applied in create-app.ts. */
export const contactRouter = Router();

// No line breaks in name/phone: they end up in the subject line and header-like text.
const singleLine = (max: number) => z.string().trim().max(max).regex(/^[^\r\n]*$/, 'Χωρίς αλλαγές γραμμής.');

export const contactSchema = z.object({
  name: singleLine(100).min(2, 'Γράψτε το ονοματεπώνυμό σας.'),
  email: z.string().trim().toLowerCase().email('Γράψτε ένα έγκυρο email.').max(254),
  phone: singleLine(30)
    .regex(/^[0-9+()\s-]*$/, 'Γράψτε μόνο αριθμούς.')
    .optional()
    .transform((s) => s || undefined),
  message: z.string().trim().min(10, 'Γράψτε το μήνυμά σας (τουλάχιστον 10 χαρακτήρες).').max(5000),
  // Honeypot: hidden from people, filled in by bots.
  website: z.string().max(200).optional(),
});

contactRouter.post('/', async (req, res) => {
  const body = contactSchema.safeParse(req.body);
  if (!body.success) {
    res.status(400).json(formError(body.error));
    return;
  }
  const { website, ...message } = body.data;
  // Bots get the same answer as people, so they can't tell they were filtered.
  if (website) {
    res.json({ ok: true });
    return;
  }
  const config = mailConfig();
  if (!config) {
    console.error('Contact form: SMTP_HOST, CONTACT_TO or CONTACT_FROM is not set.');
    res.status(503).json({ error: 'Η αποστολή μηνυμάτων δεν είναι διαθέσιμη αυτή τη στιγμή. Καλέστε μας στο τηλέφωνο.' });
    return;
  }
  try {
    await sendContactMail(config, message);
  } catch (err) {
    console.error('Contact form: sending failed', err);
    res.status(502).json({ error: 'Το μήνυμα δεν στάλθηκε. Δοκιμάστε ξανά σε λίγο ή καλέστε μας στο τηλέφωνο.' });
    return;
  }
  res.json({ ok: true });
});
