const express = require('express');
const bodyParser = require('body-parser');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
// [추가] 창원대 e-캠퍼스에서 과제, 전체 알림(공지), 쪽지를 모두 크롤링해 오는 모듈 불러오기
const { fetchEcampusAll } = require('./ecampusCrawler');

const app = express();

// 9주차 실습2 스타일 반영: body-parser 기반 JSON 본문 처리 (nunjucks 미사용)
app.use(bodyParser.json());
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
        return res.json(holidays);
    } catch (error) {
        return res.status(500).json({ message: '공휴일 조회 실패' });
    }
});

let userCounter = 0;
const users = [];
const sessions = new Map();
const cookieName = 'planner_session';
// [추가] 모든 경로(/)에서 세션 쿠키를 읽도록 path 수정
const cookieOptions = { httpOnly: true, sameSite: 'lax', path: '/' };

// 크롤링 데이터 중복 방지 병합 기능
function mergeEcampusData(user, crawled) {
    for (let i = 0; i < crawled.tasks.length; i++) {
        const item = crawled.tasks[i];
        let exists = false;

        for (let j = 0; j < user.tasks.length; j++) {
            if (user.tasks[j].title === item.title && user.tasks[j].date === item.date) {
                exists = true;
                break;
            }
        }

        if (!exists) {
            user.tasks.push({
                id: randomUUID(),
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

function sessionId(req) {
    return req.headers.cookie?.split(';').map((part) => part.trim())
        .find((part) => part.startsWith(`${cookieName}=`))
        ?.slice(cookieName.length + 1);
}

// 회원가입
app.post('/auth/register', async (req, res) => {
    const body = req.body;
    console.log(req.body);

    if (!body.username)
        return res.status(400).json({ message: 'username을 보내주세요' });
    else if (!body.password)
        return res.status(400).json({ message: 'password를 보내주세요' });
    else if (!body.nickname)
        return res.status(400).json({ message: 'nickname을 보내주세요' });

    const exists = users.find((user) => user.username == body.username);
    if (exists)
        return res.status(400).json({ message: '이미 존재하는 아이디입니다' });

    // [추가] 회원가입 시 입력한 아이디·비밀번호로 e-캠퍼스 로그인 및 초기 크롤링 시도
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
        // [추가] e-캠퍼스 연동 계정 여부 및 공지/쪽지 필드 초기화
        isEcampus,
        tasks: [],
        notes: {},
        notices: [],
        messages: []
    };

    // [추가] e-캠퍼스 인증 성공 시 크롤링한 데이터 자동 저장
    if (isEcampus && crawled) {
        mergeEcampusData(data, crawled);
    }

    users.push(data);
    return res.status(201).json({
        id: data.id,
        username: data.username,
        nickname: data.nickname,
        // [추가] 클라이언트에 e-캠퍼스 연동 여부 반환
        isEcampus: data.isEcampus
    });
});

// 로그인 (JSON 방식)
app.post('/auth/login', async (req, res) => {
    const body = req.body;
    console.log(req.body);

    if (!body.username)
        return res.status(400).json({ message: 'username을 보내주세요' });
    else if (!body.password)
        return res.status(400).json({ message: 'password를 보내주세요' });

    const user = users.find(
        (u) => u.username == body.username && u.password == body.password
    );
    if (!user)
        return res.status(401).json({ message: '아이디 또는 비밀번호가 일치하지 않습니다' });

    // [추가] e-캠퍼스 계정 로그인 시 최신 데이터 자동 동기화
    if (user.isEcampus) {
        try {
            const crawled = await fetchEcampusAll(user.username, user.password);
            mergeEcampusData(user, crawled);
        } catch {}
    }

    sessions.delete(sessionId(req));
    const id = randomUUID();
    sessions.set(id, user.id);
    res.cookie(cookieName, id, cookieOptions);
    return res.json({
        message: '로그인 성공',
        user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname,
            // [추가] 로그인 응답에 e-캠퍼스 계정 여부 포함
            isEcampus: user.isEcampus
        }
    });
});

// 세션 복원 / 현재 로그인 사용자 조회 (JSON 방식)
app.get('/auth/me', (req, res) => {
    const user = users.find((entry) => entry.id === sessions.get(sessionId(req)));
    res.set('Cache-Control', 'no-store');
    if (!user)
        return res.status(401).json({ message: '로그인이 필요합니다' });

    return res.json({
        user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname,
            // [추가] 세션 복원 시 e-캠퍼스 계정 여부 포함
            isEcampus: user.isEcampus
        }
    });
});

// 로그아웃 (JSON 방식)
app.post('/auth/logout', (req, res) => {
    sessions.delete(sessionId(req));
    return res.clearCookie(cookieName, cookieOptions).json({ message: '로그아웃 성공' });
});

// e-캠퍼스 수동 동기화 기능
app.post('/api/ecampus/sync', async function (req, res) {
    const user = users.find(function (entry) {
        return entry.id === sessions.get(sessionId(req));
    });
    if (!user) return res.status(401).json({ message: '로그인이 필요합니다.' });
    if (!user.isEcampus) return res.status(403).json({ message: 'e-캠퍼스 연동 계정이 아닙니다.' });

    try {
        const crawled = await fetchEcampusAll(user.username, user.password);
        mergeEcampusData(user, crawled);
        return res.json({
            message: `과제 ${crawled.tasks.length}개, 알림 ${crawled.notices.length}개, 쪽지 ${crawled.messages.length}개를 가져왔습니다.`,
            tasks: user.tasks,
            notices: user.notices,
            messages: user.messages
        });
    } catch (error) {
        return res.status(500).json({ message: error.message || 'e-캠퍼스 연동 중 오류가 발생했습니다.' });
    }
});

// 계정별 플래너 데이터 조회
app.get('/planner/:username', (req, res) => {
    const user = users.find((u) => u.username == req.params.username);
    if (!user)
        return res.status(404).json({ message: '사용자를 찾을 수 없습니다' });

    return res.json({
        tasks: user.tasks,
        notes: user.notes,
        // [추가] 계정별 공지·쪽지 데이터 함께 반환
        notices: user.notices || [],
        messages: user.messages || []
    });
});

// 계정별 플래너 데이터 저장
app.put('/planner/:username', (req, res) => {
    const user = users.find((u) => u.username == req.params.username);
    if (!user)
        return res.status(404).json({ message: '사용자를 찾을 수 없습니다' });

    if (Array.isArray(req.body.tasks))
        user.tasks = req.body.tasks;
    if (req.body.notes && typeof req.body.notes === 'object')
        user.notes = req.body.notes;
    // [추가] 계정별 공지·쪽지 데이터 함께 저장
    if (Array.isArray(req.body.notices))
        user.notices = req.body.notices;
    if (Array.isArray(req.body.messages))
        user.messages = req.body.messages;

    return res.json({
        tasks: user.tasks,
        notes: user.notes,
        notices: user.notices,
        messages: user.messages
    });
});

function startServer(defaultPort = 4173) {
    const host = '0.0.0.0'; // render에 올린다고 포트를 잠깐 0.0.0.0으로 설정할게.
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
