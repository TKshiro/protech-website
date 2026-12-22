const crypto = require('crypto');
const { validateContactPayload } = require('./contact-validation');

module.exports = async (req, res) => {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,POST');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version, Authorization'
  );

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // Reject blank or incomplete contact posts before any spreadsheet access.
  let validatedContact = null;
  if (req.method === 'POST') {
    let payload = req.body;
    if (typeof payload === 'string') {
      try {
        payload = payload ? JSON.parse(payload) : {};
      } catch (err) {
        return res.status(400).json({
          error: 'Request body must be valid JSON.',
          fields: { body: 'Invalid JSON.' }
        });
      }
    }
    if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
      const honeypot = [payload.website, payload.company_url]
        .some((value) => typeof value === 'string' && value.trim());
      if (honeypot) {
        return res.status(200).json({ success: true });
      }
    }
    const validation = validateContactPayload(payload);
    if (!validation.ok) {
      return res.status(400).json({ error: validation.error, fields: validation.fields });
    }
    validatedContact = validation.value;
  }

  const spreadsheetId = process.env.SPREADSHEET_ID;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const googleCredsEnv = process.env.GOOGLE_SERVICE_ACCOUNT;

  // Administrative reads and updates fail closed when no password is configured.
  // The public contact form (POST) does not use this credential.
  if (req.method === 'GET' || req.method === 'PATCH') {
    if (!adminPassword) {
      return res.status(503).json({
        error: 'Admin authentication is not configured. Set the ADMIN_PASSWORD environment variable.'
      });
    }

    const authHeader = req.headers.authorization || '';
    const match = authHeader.match(/^Bearer (.+)$/i);
    if (!match) {
      return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }
    const clientHash = match[1];
    const expectedHash = crypto.createHash('sha256').update(adminPassword).digest('hex');
    if (clientHash !== expectedHash) {
      return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
  }

  // Find Google credentials
  let credentials;
  if (googleCredsEnv) {
    try {
      credentials = JSON.parse(googleCredsEnv);
    } catch (err) {
      console.error('Failed to parse GOOGLE_SERVICE_ACCOUNT environment variable:', err);
    }
  }

  if (!credentials) {
    // Local development fallback
    const fs = require('fs');
    const path = require('path');
    const localKeyPath = path.resolve(process.cwd(), 'google-service-account.json');
    if (fs.existsSync(localKeyPath)) {
      try {
        credentials = JSON.parse(fs.readFileSync(localKeyPath, 'utf8'));
      } catch (err) {
        console.error('Failed to read local google-service-account.json:', err);
      }
    }
  }

  if (!credentials) {
    return res.status(500).json({
      error: 'Google Service Account credentials missing. Please set GOOGLE_SERVICE_ACCOUNT environment variable or place google-service-account.json in root.'
    });
  }

  if (!spreadsheetId) {
    return res.status(500).json({
      error: 'SPREADSHEET_ID environment variable is missing.'
    });
  }

  const { google } = require('googleapis');
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/spreadsheets'],
  });
  const sheets = google.sheets({ version: 'v4', auth });

  // Get sheet name dynamically from first sheet in the spreadsheet
  let sheetName = 'Sheet1';
  try {
    const meta = await sheets.spreadsheets.get({ spreadsheetId });
    if (meta.data.sheets && meta.data.sheets.length > 0) {
      sheetName = meta.data.sheets[0].properties.title;
    }
  } catch (err) {
    console.warn('Could not fetch sheet name metadata:', err.message);
  }

  const range = `${sheetName}!A:M`; // Columns: id, date, inquiry_type, name, company, email, phone, budget, referral_source, message, status, travel, messenger

  try {
    // 2. POST Handler: Append a new inquiry
    if (req.method === 'POST') {
      const { id, date, inquiry_type, name, company, email, phone, budget, referral_source, message, status, travel, messenger } = validatedContact;
      const headers = ['id', 'date', 'inquiry_type', 'name', 'company', 'email', 'phone', 'budget', 'referral_source', 'message', 'status', 'travel', 'messenger'];

      // Check if Sheet exists and is blank. If so, write headers first.
      let currentRows;
      try {
        const checkRes = await sheets.spreadsheets.values.get({
          spreadsheetId,
          range: `${sheetName}!A1:M1`,
        });
        currentRows = checkRes.data.values;
      } catch (err) {
        console.warn(`Could not read ${sheetName} A1 (might be empty/not exist):`, err.message);
      }

      if (!currentRows || currentRows.length === 0) {
        // Initialize Sheet with headers
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${sheetName}!A1:M1`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [headers] },
        });
      } else if (!currentRows[0].includes('messenger')) {
        await sheets.spreadsheets.values.update({
          spreadsheetId,
          range: `${sheetName}!M1`,
          valueInputOption: 'USER_ENTERED',
          requestBody: { values: [['messenger']] },
        });
      }

      const travelStr = travel ? JSON.stringify(travel) : '';
      const values = [
        [
          id || '',
          date || new Date().toISOString(),
          inquiry_type || '',
          name || '',
          company || '',
          email || '',
          phone || '',
          budget || '',
          referral_source || '',
          message || '',
          status || '未対応',
          travelStr,
          messenger || '',
        ],
      ];

      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range,
        valueInputOption: 'USER_ENTERED',
        requestBody: { values },
      });

      return res.status(200).json({ success: true });
    }

    // 3. GET Handler: Retrieve all inquiries
    if (req.method === 'GET') {
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
      });

      const rows = response.data.values || [];
      if (rows.length <= 1) {
        return res.status(200).json([]);
      }

      const headers = rows[0];
      const dataRows = rows.slice(1);

      const contacts = dataRows.map((row) => {
        const item = {};
        headers.forEach((header, index) => {
          let val = row[index] || '';
          if (header === 'travel') {
            try {
              val = val ? JSON.parse(val) : {};
            } catch (_) {}
          }
          item[header] = val;
        });
        return item;
      });

      return res.status(200).json(contacts);
    }

    // 4. PATCH Handler: Update the status of a specific inquiry by ID
    if (req.method === 'PATCH') {
      const { id, status } = req.body;
      if (!id || !status) {
        return res.status(400).json({ error: 'Missing parameters: id and status are required.' });
      }

      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
      });

      const rows = response.data.values || [];
      const rowIndex = rows.findIndex((row) => row[0] === id);

      if (rowIndex === -1) {
        return res.status(404).json({ error: 'Inquiry not found.' });
      }

      // K corresponds to the 11th column (status)
      const cellRange = `${sheetName}!K${rowIndex + 1}`;
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: cellRange,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [[status]],
        },
      });

      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: 'Method not allowed.' });
  } catch (err) {
    console.error('API execution failed:', err);
    return res.status(500).json({ error: err.message });
  }
};
