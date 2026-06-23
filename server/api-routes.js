/** Rotas REST compartilhadas — local (npm start) e Vercel serverless */
export async function handleApiRoute({ method, path, headers, body, db, onlineCount = 0 }) {
  const authUser = () => {
    const token = headers['x-auth-token'] || headers['X-Auth-Token'];
    if (!token) throw new Error('Não autenticado');
    return db.auth(token);
  };

  if (path === '/api/health' && method === 'GET') {
    return { status: 200, data: { ok: true, service: 'weedsnook', users: db.data.users.length, online: onlineCount } };
  }

  if (path === '/api/ranking' && method === 'GET') {
    return { status: 200, data: db.getRanking(100) };
  }

  if (path === '/api/register' && method === 'POST') {
    const { username, password } = body;
    const user = await db.register(username, password);
    return { status: 200, data: user };
  }

  if (path === '/api/login' && method === 'POST') {
    const { username, password } = body;
    const user = await db.login(username, password);
    return { status: 200, data: user };
  }

  if (path === '/api/me' && method === 'GET') {
    const user = authUser();
    return { status: 200, data: db.sanitizeUser(user) };
  }

  if (path === '/api/profile' && method === 'PUT') {
    const user = authUser();
    const updated = await db.updateUser(user.id, body);
    return { status: 200, data: updated };
  }

  if (path === '/api/friends' && method === 'GET') {
    const user = authUser();
    const friends = db.getFriends(user.id).map(f => ({ ...f, online: false }));
    return { status: 200, data: friends };
  }

  if (path === '/api/friends/add' && method === 'POST') {
    const user = authUser();
    const friend = await db.addFriend(user.id, body.username);
    return { status: 200, data: friend };
  }

  if (path === '/api/shop/buy' && method === 'POST') {
    const user = authUser();
    const { itemType, itemId, price } = body;
    await db.spendChips(user.id, price);
    const u = db.findUserById(user.id);
    if (itemType === 'cue') {
      if (!u.ownedCues.includes(itemId)) u.ownedCues.push(itemId);
      u.activeCue = itemId;
    } else if (itemType === 'table') {
      if (!u.ownedTables.includes(itemId)) u.ownedTables.push(itemId);
      u.activeTable = itemId;
    }
    await db.save();
    return { status: 200, data: db.sanitizeUser(u) };
  }

  if (path === '/api/rooms' && method === 'POST') {
    const user = authUser();
    const room = await db.createRoom(user.id, body);
    return { status: 200, data: room };
  }

  if (path.startsWith('/api/rooms/') && method === 'POST') {
    const user = authUser();
    const roomId = path.split('/')[3];
    const room = await db.joinRoom(roomId, user.id);
    return { status: 200, data: room };
  }

  return { status: 404, data: { error: 'Não encontrado' } };
}
