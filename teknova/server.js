const http = require('http');
const fs = require('fs');
const path = require('path');

const rootDir = __dirname;
const dataDir = path.join(rootDir, 'data');
const usersFile = path.join(dataDir, 'users.json');
const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,}$/;

function isValidEmail(value) {
  return EMAIL_REGEX.test(value);
}

function isValidUsername(value) {
  return USERNAME_REGEX.test(value);
}

function isValidPassword(value) {
  return typeof value === 'string' && value.length >= 6;
}

function ensureDataFile() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  if (!fs.existsSync(usersFile)) {
    fs.writeFileSync(usersFile, '[]', 'utf8');
  }
}

function readUsers() {
  ensureDataFile();
  try {
    return JSON.parse(fs.readFileSync(usersFile, 'utf8'));
  } catch (error) {
    return [];
  }
}

function writeUsers(users) {
  ensureDataFile();
  fs.writeFileSync(usersFile, JSON.stringify(users, null, 2), 'utf8');
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function sanitizeUser(user = {}, defaults = {}, includePassword = false) {
  const result = {
    fullname: String(user.fullname || defaults.fullname || '').trim(),
    email: String(user.email || defaults.email || '').trim(),
    username: String(user.username || defaults.username || '').trim(),
    role: user.role || defaults.role || 'cliente',
    status: user.status || defaults.status || 'activo'
  };
  if (includePassword) {
    result.password = String(user.password || defaults.password || '');
  }
  return result;
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const contentType = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
  }[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No encontrado');
      return;
    }
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/api/register' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { fullname, email, username, password, confirmPassword, role, status } = body;

      if (!fullname || !email || !username || !password || !confirmPassword) {
        return sendJson(res, 400, { ok: false, message: 'Completa todos los campos.' });
      }
      if (!isValidEmail(email)) {
        return sendJson(res, 400, { ok: false, message: 'Ingresa un correo válido.' });
      }
      if (!isValidUsername(username)) {
        return sendJson(res, 400, { ok: false, message: 'El usuario debe tener al menos 3 caracteres y solo puede incluir letras, números, puntos, guiones o guiones bajos.' });
      }
      if (!isValidPassword(password)) {
        return sendJson(res, 400, { ok: false, message: 'La contraseña debe tener al menos 6 caracteres.' });
      }
      if (password !== confirmPassword) {
        return sendJson(res, 400, { ok: false, message: 'Las contraseñas no coinciden.' });
      }

      const users = readUsers();
      const existing = users.find(user => user.username === username || user.email === email);
      if (existing) {
        return sendJson(res, 409, { ok: false, message: 'Ya existe un usuario con ese correo o nombre de usuario.' });
      }

      const safeUser = sanitizeUser({ fullname, email, username, password, role, status }, { role: 'cliente', status: 'activo' }, false);
      users.push({ fullname, email, username, password, role, status });
      writeUsers(users);
      return sendJson(res, 201, { ok: true, message: 'Cuenta creada correctamente.', user: safeUser });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname === '/api/list-users' && (req.method === 'GET' || req.method === 'POST')) {
    try {
      const users = readUsers().map(user => sanitizeUser(user, {}, false));
      return sendJson(res, 200, { ok: true, users });
    } catch (error) {
      return sendJson(res, 500, { ok: false, message: 'Error cargando usuarios.' });
    }
  }

  if (pathname === '/api/admin/users' && req.method === 'GET') {
    try {
      const users = readUsers().map(user => sanitizeUser(user, {}, true));
      return sendJson(res, 200, { ok: true, users });
    } catch (error) {
      return sendJson(res, 500, { ok: false, message: 'Error cargando usuarios.' });
    }
  }

  if (pathname.startsWith('/api/admin/users/') && req.method === 'GET') {
    try {
      const pathParts = pathname.split('/');
      const userId = decodeURIComponent(pathParts[pathParts.length - 1]);
      const users = readUsers();
      const user = users.find(item => String(item.username) === String(userId) || String(item.email) === String(userId) || String(item.id || '') === String(userId));
      if (!user) {
        return sendJson(res, 404, { ok: false, message: 'Usuario no encontrado.' });
      }
      return sendJson(res, 200, { ok: true, user: sanitizeUser(user, {}, true) });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname === '/api/admin/users' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { fullname, email, username, password, role, status } = body;

      if (!fullname || !email || !username || !password) {
        return sendJson(res, 400, { ok: false, message: 'Completa nombre, correo, usuario y contraseña.' });
      }

      if (!isValidEmail(email)) {
        return sendJson(res, 400, { ok: false, message: 'Correo inválido.' });
      }

      if (!isValidUsername(username)) {
        return sendJson(res, 400, { ok: false, message: 'Nombre de usuario inválido.' });
      }

      if (!isValidPassword(password)) {
        return sendJson(res, 400, { ok: false, message: 'La contraseña debe tener al menos 6 caracteres.' });
      }

      const users = readUsers();
      const exists = users.some(user => user.username === username || user.email === email);
      if (exists) {
        return sendJson(res, 409, { ok: false, message: 'Ya existe un usuario con esos datos.' });
      }

      const safeUser = sanitizeUser({ fullname, email, username, password, role, status }, { role: 'cliente', status: 'activo' }, false);
      users.push({ fullname, email, username, password, role, status });
      writeUsers(users);
      return sendJson(res, 201, { ok: true, message: 'Usuario creado correctamente.', user: safeUser });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname.startsWith('/api/admin/users/') && req.method === 'PUT') {
    try {
      const userId = decodeURIComponent(pathname.replace(/^\/api\/admin\/users\//, ''));
      const body = await parseBody(req);
      const users = readUsers();
      const index = users.findIndex(user => String(user.username) === String(userId) || String(user.email) === String(userId) || String(user.id || '') === String(userId));
      if (index === -1) {
        return sendJson(res, 404, { ok: false, message: 'Usuario no encontrado.' });
      }

      const current = users[index];
      const updatedUser = sanitizeUser({
        ...current,
        fullname: body.fullname ?? current.fullname,
        email: body.email ?? current.email,
        username: body.username ?? current.username,
        password: body.password ?? current.password,
        role: body.role ?? current.role,
        status: body.status ?? current.status
      }, {}, false);

      users[index] = {
        ...current,
        fullname: body.fullname ?? current.fullname,
        email: body.email ?? current.email,
        username: body.username ?? current.username,
        password: body.password ?? current.password,
        role: body.role ?? current.role,
        status: body.status ?? current.status
      };
      writeUsers(users);
      return sendJson(res, 200, { ok: true, message: 'Usuario actualizado.', user: updatedUser });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname.startsWith('/api/admin/users/') && req.method === 'DELETE') {
    try {
      const userId = decodeURIComponent(pathname.replace(/^\/api\/admin\/users\//, ''));
      const users = readUsers();
      const filtered = users.filter(user => String(user.username) !== String(userId) && String(user.email) !== String(userId) && String(user.id || '') !== String(userId));
      if (filtered.length === users.length) {
        return sendJson(res, 404, { ok: false, message: 'Usuario no encontrado.' });
      }

      writeUsers(filtered);
      return sendJson(res, 200, { ok: true, message: 'Usuario eliminado.' });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname === '/api/login' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { username, password } = body;

      if (!username || !password) {
        return sendJson(res, 400, { ok: false, message: 'Completa tus credenciales.' });
      }

      const users = readUsers();
      const isAdmin = username === 'admin' && password === 'admin';
      const user = users.find(item => (item.username === username || item.email === username) && item.password === password);

      if (isAdmin || user) {
        const responseUser = user || { username, fullname: 'Administrador', email: 'admin@teknova.local', role: 'administrador' };
        return sendJson(res, 200, { ok: true, user: { username: responseUser.username || username, fullname: responseUser.fullname || 'Administrador', email: responseUser.email || 'admin@teknova.local', role: responseUser.role || 'cliente' } });
      }

      return sendJson(res, 401, { ok: false, message: 'Usuario o contraseña incorrectos.' });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname === '/api/recover' && req.method === 'POST') {
    try {
      const body = await parseBody(req);
      const { userOrEmail, newPassword, confirmNewPassword } = body;

      if (!userOrEmail || !newPassword || !confirmNewPassword) {
        return sendJson(res, 400, { ok: false, message: 'Completa todos los campos.' });
      }

      if (newPassword !== confirmNewPassword) {
        return sendJson(res, 400, { ok: false, message: 'Las contraseñas no coinciden.' });
      }

      const users = readUsers();
      const user = users.find(item => item.username === userOrEmail || item.email === userOrEmail);
      if (!user) {
        return sendJson(res, 404, { ok: false, message: 'No se encontró una cuenta con ese usuario o correo.' });
      }

      user.password = newPassword;
      writeUsers(users);
      return sendJson(res, 200, { ok: true, message: 'Contraseña actualizada.' });
    } catch (error) {
      return sendJson(res, 400, { ok: false, message: 'Solicitud inválida.' });
    }
  }

  if (pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, message: 'Servidor activo' });
  }

  let filePath = path.join(rootDir, pathname);
  if (pathname.endsWith('/')) {
    filePath = path.join(filePath, 'index.html');
  }

  if (!filePath.startsWith(rootDir)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Acceso denegado');
    return;
  }

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    return sendFile(res, filePath);
  }

  const fallbackPath = path.join(rootDir, 'index.html');
  return sendFile(res, fallbackPath);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '127.0.0.1', () => {
  console.log(`Servidor corriendo en http://127.0.0.1:${PORT}`);
});
