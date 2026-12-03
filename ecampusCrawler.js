const puppeteer = require('puppeteer');

async function fetchEcampusAll(studentId, password) {
    const browser = await puppeteer.launch({
        headless: 'new'
    });
    const page = await browser.newPage();

    try {
        await page.goto('https://ecampus.changwon.ac.kr/login.php', { waitUntil: 'networkidle2' });

        await page.evaluate((id, pw) => {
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

        if (page.url().includes('login')) {
            throw new Error('e-캠퍼스 로그인에 실패했습니다. 학번과 비밀번호를 확인하세요.');
        }

        // 1. 월간 달력(view=month)에서 예정된 과제/퀴즈 추출
        await page.goto('https://ecampus.changwon.ac.kr/calendar/view.php?view=month', {
            waitUntil: 'networkidle2'
        });

        const todayStr = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });

        const tasks = await page.evaluate((today) => {
            const results = [];
            const [year, month] = today.split('-');
            const cells = document.querySelectorAll('table.calendarmonth td');

            cells.forEach((td) => {
                if (td.classList.contains('dayblank') || td.classList.contains('weekend_blank')) return;

                const dayEl = td.querySelector('.day a, .day');
                const dayNum = dayEl?.innerText.trim().match(/^\d{1,2}/)?.[0];
                if (!dayNum) return;

                const dateStr = `${year}-${month}-${dayNum.padStart(2, '0')}`;
                if (dateStr < today) return;

                const eventLinks = td.querySelectorAll('ul li a');
                eventLinks.forEach((a) => {
                    const title = a.innerText.trim();
                    const li = a.closest('li');
                    const isDurationBar = li?.className.includes('duration') && !title.includes('종료') && !title.includes('제출') && !title.includes('과제');
                    if (!title || isDurationBar) return;

                    let timeStr = '23:59';
                    const timeMatch = title.match(/(오전|오후)?\s*(\d{1,2})시\s*(\d{1,2})?분?/);
                    if (timeMatch) {
                        let hour = Number(timeMatch[2]);
                        const min = (timeMatch[3] || '00').padStart(2, '0');
                        if (timeMatch[1] === '오후' && hour < 12) hour += 12;
                        if (timeMatch[1] === '오전' && hour === 12) hour = 0;
                        timeStr = `${String(hour).padStart(2, '0')}:${min}`;
                    }

                    results.push({
                        title: `[이캠] ${title}`,
                        date: dateStr,
                        time: timeStr,
                        category: 'work'
                    });
                });
            });

            return results;
        }, todayStr);

        // 2. 전체 알림(공지/자료/과제 등록 알림) 추출
        await page.goto('https://ecampus.changwon.ac.kr/local/ubnotification/', {
            waitUntil: 'networkidle2'
        });

        const notices = await page.evaluate(() => {
            const results = [];
            const items = document.querySelectorAll('.ubnotification .well .media');

            items.forEach((item) => {
                const linkEl = item.querySelector('a');
                const headingEl = item.querySelector('.media-heading');
                const timeEl = item.querySelector('.timeago');
                const descEl = item.querySelector('.media-body > p:last-child');

                if (!headingEl) return;

                results.push({
                    course: headingEl.innerText.trim(),
                    time: timeEl?.innerText.trim() || '',
                    content: descEl?.innerText.trim() || '',
                    url: linkEl?.getAttribute('href') || ''
                });
            });

            return results.slice(0, 15);
        });

        // 3. 쪽지 목록 추출
        await page.goto('https://ecampus.changwon.ac.kr/local/ubmessage/', {
            waitUntil: 'networkidle2'
        });

        const messages = await page.evaluate(() => {
            const results = [];
            const items = document.querySelectorAll('.ubmessage .message_list ul.media-list > li.media');

            items.forEach((item) => {
                const senderEl = item.querySelector('.media-heading');
                const timeEl = item.querySelector('.time');
                const msgEl = item.querySelector('.msg');
                const linkEl = item.querySelector('.media-body > a');

                if (!senderEl || !msgEl) return;

                results.push({
                    sender: senderEl.innerText.trim(),
                    time: timeEl?.innerText.trim() || '',
                    content: msgEl.innerText.trim(),
                    url: linkEl?.getAttribute('href') || ''
                });
            });

            return results.slice(0, 15);
        });

        return { tasks, notices, messages };
    } finally {
        await browser.close();
    }
}

module.exports = { fetchEcampusAll };