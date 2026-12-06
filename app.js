const express = require('express');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
// [추가] 창원대 e-캠퍼스에서 과제, 전체 알림(공지), 쪽지를 모두 크롤링해 오는 모듈 불러오기
const { fetchEcampusAll } = require('./ecampusCrawler');

const app = express();

app.use(express.json());
app.use(express.urlencoded({
    extended: false
}));
app.use(express.static(path.join(__dirname, 'public')));

// 공휴일 API
app.get('/api/holidays/:year', async (req, res) => {
    const year = req.params.year;

    try {
        const response = await fetch(
            `https://date.nager.at/api/v3/PublicHolidays/${year}/KR`
        );

        if (!response.ok) {
            throw new Error('공휴일 조회 실패');
        }

        const holidays = await response.json();
        res.json(holidays);
    } catch (error) {
        res.status(500).send('공휴일 조회 실패');
    }
});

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

// [수정] 학번과 비밀번호를 받아 창원대 e-캠퍼스의 과제·공지/알림·쪽지를 한 번에 크롤링해 반환하는 API
app.post('/api/ecampus/sync', async (req, res) => {
    const { studentId, password } = req.body;
    // 학번이나 비밀번호가 비어있으면 400 에러 반환
    if (!studentId || !password) {
        return res.status(400).send('학번과 비밀번호를 모두 입력해 주세요.');
    }

    try {
        // Puppeteer 크롤러를 실행해 과제(tasks), 공지/알림(notices), 쪽지(messages) 목록 추출
        const { tasks, notices, messages } = await fetchEcampusAll(studentId, password);
        res.send({
            message: `과제 ${tasks.length}개, 알림 ${notices.length}개, 쪽지 ${messages.length}개를 가져왔습니다.`,
            tasks,
            notices,
            messages
        });
    } catch (error) {
        // 로그인 실패 또는 크롤링 오류 발생 시 에러 메시지 반환
        res.status(500).send(error.message || 'e-캠퍼스 연동 중 오류가 발생했습니다.');
    }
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
