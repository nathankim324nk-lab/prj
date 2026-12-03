const express = require('express');
const bodyParser = require('body-parser');
const path = require('node:path');

const app = express();
app.listen(52273, () => {
    console.log('127.0.0.1:52273');
});

app.use(express.json());
app.use(express.urlencoded({
    extended: false
}));
app.use(bodyParser.urlencoded({
    extended: true
}));
app.use(express.static(path.join(__dirname, 'public')));

let userConuter = 0;
const users = [];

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
        nickname: body.nickname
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

    res.send({
        message: '로그인 성공',
        user: {
            id: user.id,
            username: user.username,
            nickname: user.nickname
        }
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
        name: name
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