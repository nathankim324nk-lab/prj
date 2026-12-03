const express = require('express');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const app = express();

app.use(express.json());
app.use(express.urlencoded({
    extended: false
}));
app.use(express.static(path.join(__dirname, 'public')));

let userConuter = 0;
const users = [];
const sessions = new Map();
const cookieName = 'planner_session';
const cookieOptions = { httpOnly: true, sameSite: 'lax', path: '/auth' };

function sessionId(req) {
    return req.headers.cookie?.split(';').map((part) => part.trim())
        .find((part) => part.startsWith(`${cookieName}=`))
        ?.slice(cookieName.length + 1);
}

// 회원가입
app.post('/auth/register', (req, res) => {
    const body = req.body;
    if (!body.username)
        return res.status(400).send('username을 보내주세요');
    else if (!body.password)
        return res.status(400).send('password를 보내주세요');
    else if (!body.nickname)
        return res.status(400).send('nickname을 보내주세요');

    const exists = users.find((user) => user.username == body.username);
    if (exists)
        return res.status(400).send('이미 존재하는 아이디입니다');

    const data = {
        id: userConuter++,
        username: body.username,
        password: body.password,
        nickname: body.nickname,
        tasks: [],
        notes: {}
    };
    users.push(data);
    res.send({
        id: data.id,
        username: data.username,
        nickname: data.nickname
    });
});

// 로그인
app.post('/auth/login', (req, res) => {
    const body = req.body;
    if (!body.username)
        return res.status(400).send('username을 보내주세요');
    else if (!body.password)
        return res.status(400).send('password를 보내주세요');

    const user = users.find(
        (u) => u.username == body.username && u.password == body.password
    );
    if (!user)
        return res.status(401).send('아이디 또는 비밀번호가 일치하지 않습니다');

    sessions.delete(sessionId(req));
    const id = randomUUID();
    sessions.set(id, user.id);
    res.cookie(cookieName, id, cookieOptions);
    res.send({
        message: '로그인 성공',
        user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname
        }
    });
});

app.get('/auth/me', (req, res) => {
    const user = users.find((entry) => entry.id === sessions.get(sessionId(req)));
    res.set('Cache-Control', 'no-store');
    if (!user)
        return res.status(401).send('로그인이 필요합니다');

    res.send({ user: { id: user.id, username: user.username, nickname: user.nickname } });
});

app.post('/auth/logout', (req, res) => {
    sessions.delete(sessionId(req));
    res.clearCookie(cookieName, cookieOptions).send({ message: '로그아웃 성공' });
});

// 계정별 플래너 데이터 조회
app.get('/planner/:username', (req, res) => {
    const user = users.find((u) => u.username == req.params.username);
    if (!user)
        return res.status(404).send('사용자를 찾을 수 없습니다');

    res.send({
        tasks: user.tasks,
        notes: user.notes
    });
});

// 계정별 플래너 데이터 저장
app.put('/planner/:username', (req, res) => {
    const user = users.find((u) => u.username == req.params.username);
    if (!user)
        return res.status(404).send('사용자를 찾을 수 없습니다');

    if (Array.isArray(req.body.tasks))
        user.tasks = req.body.tasks;
    if (req.body.notes && typeof req.body.notes === 'object')
        user.notes = req.body.notes;

    res.send({
        tasks: user.tasks,
        notes: user.notes
    });
});

app.get('/user', (req, res) => {
    res.send(users);
});

app.get('/user/:id', (req, res) => {
    const id = req.params.id;
    const filtered = users.filter((user) => user.id == id);

    if (filtered.length == 1)
        res.send(filtered[0]);
    else
        res.status(404).send('데이터가 존재하지 않습니다');
});

app.post('/user', (req, res) => {
    const body = req.body;
    if (!body.name)
        return res.status(400).send('name을 보내주세요');
    const name = body.name;

    const data = {
        id: userConuter++,
        name: name,
        tasks: [],
        notes: {}
    };
    users.push(data);
    res.send(data);
});

app.put('/user/:id', (request, response) => {
    const id = request.params.id;
    const user = users.find((user) => user.id == id);
    if (user) {
        if (request.body.name)
            user.name = request.body.name;
        response.send(user);
    } else {
        response.status(404).send('데이터가 존재하지 않습니다.');
    }
});

app.delete('/user/:id', (request, response) => {
    const id = request.params.id;
    const index = users.findIndex((user) => user.id == id);
    if (index != -1) {
        users.splice(index, 1);
        response.send('제거했습니다');
    } else {
        response.status(404).send('데이터가 존재하지 않습니다.');
    }
});

function startServer(defaultPort = 4173) {
    const host = '127.0.0.1';
    const port = Number(process.env.PORT ?? defaultPort);
    const server = app.listen(port, host, () => {
        console.log(`?? ??? ? http://${host}:${server.address().port}`);
    });
    server.on('error', (error) => {
        console.error(`?? ???? ??? ? ????. ${error.message}`);
        process.exitCode = 1;
    });
    return server;
}

if (require.main === module) {
    startServer();
}

module.exports = app;
module.exports.startServer = startServer;
