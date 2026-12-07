const puppeteer = require('puppeteer');

// e-캠퍼스 과제·알림·쪽지 통합 크롤링 기능
async function fetchEcampusAll(studentId, password) {
    const browser = await puppeteer.launch({
        headless: 'new'
    });
    const page = await browser.newPage();

    try {
        // 1. e-캠퍼스 자동 로그인 기능
        await page.goto('https://ecampus.changwon.ac.kr/login.php', { waitUntil: 'networkidle2' });

        await page.evaluate(function (id, pw) {
            const personBtn = document.querySelector('.btn-person');
            if (personBtn) personBtn.click();

            const idInput = document.querySelector('#input-username');
            const pwInput = document.querySelector('#input-password');
            if (idInput) idInput.value = id;
            if (pwInput) pwInput.value = pw;

            const loginBtn = document.querySelector('input[name="loginbutton"]');
            if (loginBtn) {
                loginBtn.click();
            } else {
                const form = document.querySelector('form.form-login');
                if (form) form.submit();
            }
        }, studentId, password);

        await page.waitForNavigation({ waitUntil: 'networkidle2' });

        if (page.url().indexOf('login') !== -1) {
            throw new Error('e-캠퍼스 로그인에 실패했습니다. 학번과 비밀번호를 확인하세요.');
        }

        // 2. 월간 달력 과제/퀴즈 추출 기능
        await page.goto('https://ecampus.changwon.ac.kr/calendar/view.php?view=month', {
            waitUntil: 'networkidle2'
        });

        const now = new Date();
        const y = now.getFullYear();
        const m = now.getMonth() + 1 < 10 ? '0' + (now.getMonth() + 1) : '' + (now.getMonth() + 1);
        const d = now.getDate() < 10 ? '0' + now.getDate() : '' + now.getDate();
        const todayStr = y + '-' + m + '-' + d;

        const tasks = await page.evaluate(function (today) {
            const results = [];
            const parts = today.split('-');
            const year = parts[0];
            const month = parts[1];
            const cells = document.querySelectorAll('table.calendarmonth td');

            for (let i = 0; i < cells.length; i++) {
                const td = cells[i];
                if (td.classList.contains('dayblank') || td.classList.contains('weekend_blank')) continue;

                const dayEl = td.querySelector('.day a, .day');
                if (!dayEl) continue;

                const dayMatch = dayEl.innerText.trim().match(/^\d{1,2}/);
                if (!dayMatch) continue;

                const dayNum = dayMatch[0].length === 1 ? '0' + dayMatch[0] : dayMatch[0];
                const dateStr = year + '-' + month + '-' + dayNum;
                if (dateStr < today) continue;

                const eventLinks = td.querySelectorAll('ul li a');
                for (let j = 0; j < eventLinks.length; j++) {
                    const a = eventLinks[j];
                    const title = a.innerText.trim();
                    const li = a.closest('li');
                    const isDurationBar = li && li.className.indexOf('duration') !== -1
                        && title.indexOf('종료') === -1
                        && title.indexOf('제출') === -1
                        && title.indexOf('과제') === -1;
                    if (!title || isDurationBar) continue;

                    let timeStr = '23:59';
                    const timeMatch = title.match(/(오전|오후)?\s*(\d{1,2})시\s*(\d{1,2})?분?/);
                    if (timeMatch) {
                        let hour = Number(timeMatch[2]);
                        const minRaw = timeMatch[3] ? timeMatch[3] : '00';
                        const min = minRaw.length === 1 ? '0' + minRaw : minRaw;
                        if (timeMatch[1] === '오후' && hour < 12) hour += 12;
                        if (timeMatch[1] === '오전' && hour === 12) hour = 0;
                        const hourStr = hour < 10 ? '0' + hour : '' + hour;
                        timeStr = hourStr + ':' + min;
                    }

                    results.push({
                        title: '[이캠] ' + title,
                        date: dateStr,
                        time: timeStr,
                        category: 'work'
                    });
                }
            }

            return results;
        }, todayStr);

        // 3. 전체 알림(공지/자료/과제) 추출 기능
        await page.goto('https://ecampus.changwon.ac.kr/local/ubnotification/', {
            waitUntil: 'networkidle2'
        });

        const notices = await page.evaluate(function () {
            const results = [];
            const items = document.querySelectorAll('.ubnotification .well .media');

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const linkEl = item.querySelector('a');
                const headingEl = item.querySelector('.media-heading');
                const timeEl = item.querySelector('.timeago');
                const descEl = item.querySelector('.media-body > p:last-child');
                if (!headingEl) continue;

                results.push({
                    course: headingEl.innerText.trim(),
                    time: timeEl ? timeEl.innerText.trim() : '',
                    content: descEl ? descEl.innerText.trim() : '',
                    url: linkEl ? (linkEl.getAttribute('href') || '') : ''
                });
            }

            return results.slice(0, 15);
        });

        // 4. 쪽지 목록 추출 기능
        await page.goto('https://ecampus.changwon.ac.kr/local/ubmessage/', {
            waitUntil: 'networkidle2'
        });

        const messages = await page.evaluate(function () {
            const results = [];
            const items = document.querySelectorAll('.ubmessage .message_list ul.media-list > li.media');

            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                const senderEl = item.querySelector('.media-heading');
                const timeEl = item.querySelector('.time');
                const msgEl = item.querySelector('.msg');
                const linkEl = item.querySelector('.media-body > a');
                if (!senderEl || !msgEl) continue;

                results.push({
                    sender: senderEl.innerText.trim(),
                    time: timeEl ? timeEl.innerText.trim() : '',
                    content: msgEl.innerText.trim(),
                    url: linkEl ? (linkEl.getAttribute('href') || '') : ''
                });
            }

            return results.slice(0, 15);
        });

        return { tasks: tasks, notices: notices, messages: messages };
    } finally {
        await browser.close();
    }
}

module.exports = { fetchEcampusAll: fetchEcampusAll };