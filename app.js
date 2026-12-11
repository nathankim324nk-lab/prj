const express = require('express');
const bodyParser = require('body-parser');
const path = require('node:path');
const { fetchEcampusAll } = require('./ecampusCrawler');

const app = express();

app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

// 서버 내부 공휴일 데이터
const holidaysByYear = {
    2026: [
        { date: '2026-01-01', localName: '새해' },
        { date: '2026-02-16', localName: '설날 연휴' },
        { date: '2026-02-17', localName: '설날' },
        { date: '2026-02-18', localName: '설날 연휴' },
        { date: '2026-03-01', localName: '삼일절' },
        { date: '2026-03-02', localName: '대체공휴일(삼일절)' },
        { date: '2026-05-05', localName: '어린이날' },
        { date: '2026-05-24', localName: '부처님오신날' },
        { date: '2026-05-25', localName: '대체공휴일(부처님오신날)' },
        { date: '2026-06-06', localName: '현충일' },
        { date: '2026-08-15', localName: '광복절' },
        { date: '2026-08-17', localName: '대체공휴일(광복절)' },
        { date: '2026-09-24', localName: '추석 연휴' },
        { date: '2026-09-25', localName: '추석' },
        { date: '2026-09-26', localName: '추석 연휴' },
        { date: '2026-10-03', localName: '개천절' },
        { date: '2026-10-05', localName: '대체공휴일(개천절)' },
        { date: '2026-10-09', localName: '한글날' },
        { date: '2026-12-25', localName: '기독탄신일' }
    ]
};

// 공휴일 API
app.get('/api/holidays/:year', (req, res) => {
    const year = req.params.year;
    const holidays = holidaysByYear[year];

    if (!holidays) {
        return res.status(404).send('공휴일 데이터가 없습니다');
    }

    return res.json(holidays);
});

let userCounter = 0;
let taskCounter = 1;
const users = [];
let currentUserId = null;

// 크롤링한 과제(마감 일정 포함), 공지, 쪽지를 사용자 데이터에 병합하는 함수
function mergeEcampusData(user, crawled) {
    for (const item of crawled.tasks) {
        const exists = user.tasks.some((t) => t.title === item.title && t.date === item.date);
        if (!exists) {
            user.tasks.push({
                id: `ecampus-${taskCounter++}`,
                title: item.title,
                date: item.date,
                time: item.time,
                category: item.category,
                done: false,
                deadline: true,
                source: 'ecampus'
            });
        }
    }
    user.notices = crawled.notices || [];
    user.messages = crawled.messages || [];
}

// 회원가입
app.post('/auth/register', async (req, res) => {
    const body = req.body;
    console.log(req.body);

    if (!body.username)
        return res.status(400).send('username을 보내주세요');
    else if (!body.password)
        return res.status(400).send('password를 보내주세요');
    else if (!body.nickname)
        return res.status(400).send('nickname을 보내주세요');

    const exists = users.find((user) => user.username == body.username);
    if (exists)
        return res.status(400).send('이미 존재하는 아이디입니다');

    let isEcampus = false;
    let crawled = null;
    try {
        crawled = await fetchEcampusAll(body.username, body.password);
        isEcampus = true;
    } catch {
        isEcampus = false;
    }

    const data = {
        id: userCounter++,
        username: body.username,
        password: body.password,
        nickname: body.nickname,
        isEcampus,
        tasks: [],
        notes: {},
        notices: [],
        messages: []
    };

    if (isEcampus && crawled) {
        mergeEcampusData(data, crawled);
    }

    users.push(data);
    return res.status(201).send({
        id: data.id,
        username: data.username,
        nickname: data.nickname,
        isEcampus: data.isEcampus
    });
});

// 로그인
app.post('/auth/login', async (req, res) => {
    const body = req.body;
    console.log(req.body);

    if (!body.username)
        return res.status(400).send('username을 보내주세요');
    else if (!body.password)
        return res.status(400).send('password를 보내주세요');

    const user = users.find(
        (u) => u.username == body.username && u.password == body.password
    );
    if (!user)
        return res.status(401).send('아이디 또는 비밀번호가 일치하지 않습니다');

    if (user.isEcampus) {
        try {
            const crawled = await fetchEcampusAll(user.username, user.password);
            mergeEcampusData(user, crawled);
        } catch {}
    }

    currentUserId = user.id;

    return res.send({
        message: '로그인 성공',
        user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname,
            isEcampus: user.isEcampus
        }
    });
});

// 현재 로그인 상태 조회
app.get('/auth/me', (req, res) => {
    const user = users.find((entry) => entry.id === currentUserId);
    if (!user)
        return res.status(401).send('로그인이 필요합니다');

    return res.send({
        user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname,
            isEcampus: user.isEcampus
        }
    });
});

// 로그아웃
app.post('/auth/logout', (req, res) => {
    currentUserId = null;
    return res.send('로그아웃 성공');
});

// 로그인된 계정의 e-캠퍼스 계정 정보로 과제·알림·쪽지를 동기화하는 API
app.post('/api/ecampus/sync', async (req, res) => {
    const user = users.find((entry) => entry.id === currentUserId);
    if (!user)
        return res.status(401).send('로그인이 필요합니다.');
    if (!user.isEcampus)
        return res.status(403).send('e-캠퍼스 연동 계정이 아닙니다.');

    try {
        const crawled = await fetchEcampusAll(user.username, user.password);
        mergeEcampusData(user, crawled);
        return res.send({
            message: `과제 ${crawled.tasks.length}개, 알림 ${crawled.notices.length}개, 쪽지 ${crawled.messages.length}개를 가져왔습니다.`,
            tasks: user.tasks,
            notices: user.notices,
            messages: user.messages
        });
    } catch (error) {
        return res.status(500).send(error.message || 'e-캠퍼스 연동 중 오류가 발생했습니다.');
    }
});

// 계정별 플래너 데이터 조회
app.get('/planner/:username', (req, res) => {
    const user = users.find((u) => u.username == req.params.username);
    if (!user)
        return res.status(404).send('사용자를 찾을 수 없습니다');

    return res.send({
        tasks: user.tasks,
        notes: user.notes,
        notices: user.notices || [],
        messages: user.messages || []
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
    if (Array.isArray(req.body.notices))
        user.notices = req.body.notices;
    if (Array.isArray(req.body.messages))
        user.messages = req.body.messages;

    return res.send({
        tasks: user.tasks,
        notes: user.notes,
        notices: user.notices,
        messages: user.messages
    });
});

function startServer(defaultPort = 4173) {
    const host = '127.0.0.1';
    const port = Number(process.env.PORT ?? defaultPort);
    const server = app.listen(port, host, () => {
        console.log(`Server running at http://${host}:${server.address().port}`);
    });
    server.on('error', (error) => {
        console.error(`서버 시작 실패: ${error.message}`);
        process.exitCode = 1;
    });
    return server;
}

if (require.main === module) {
    startServer();
}

module.exports = app;
module.exports.startServer = startServer;
