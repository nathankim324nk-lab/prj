const puppeteer = require('puppeteer');

async function fetchEcampusAll(studentId, password) {
    let browser;
    let stage = 'chrome-launch';
    try {
        browser = await puppeteer.launch({ headless: true });
        const page = await browser.newPage();
        stage = 'login-page';
        await page.goto('https://ecampus.changwon.ac.kr/login.php', { waitUntil: 'networkidle2' });

        stage = 'login-form';
        await page.evaluate(() => document.querySelector('.btn-person')?.click());
        await page.waitForSelector('#input-username', { visible: true });
        await page.waitForSelector('#input-password', { visible: true });
        await page.evaluate((id, pw) => {
            document.querySelector('#input-username').value = id;
            document.querySelector('#input-password').value = pw;
            if (!document.querySelector('input[name="loginbutton"]') &&
                !document.querySelector('form.form-login')) {
                throw new Error('e-캠퍼스 로그인 제출 요소를 찾을 수 없습니다.');
            }
        }, studentId, password);

        stage = 'login-navigation';
        // Register navigation before submitting so a fast response is observed.
        await Promise.all([
            page.waitForNavigation({ waitUntil: 'networkidle2' }),
            page.evaluate(() => {
                const button = document.querySelector('input[name="loginbutton"]');
                if (button) button.click();
                else document.querySelector('form.form-login').submit();
            })
        ]);

        stage = 'login-verification';
        if (page.url().includes('login')) {
            throw new Error('e-캠퍼스 로그인에 실패했습니다. 학번과 비밀번호를 확인하세요.');
        }

        stage = 'calendar';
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

        stage = 'notices';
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

        stage = 'messages';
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

        console.info(`[ecampus] completed tasks=${tasks.length} notices=${notices.length} messages=${messages.length}`);
        return { tasks, notices, messages };
    } catch (error) {
        // Classify errors without logging credentials or page contents.
        let reason = 'operation-failed';
        const message = String(error.message);
        if (message.includes('Could not find Chrome')) reason = 'chrome-not-found';
        else if (message.includes('Failed to launch') || message.includes('No usable sandbox')) reason = 'chrome-launch-failed';
        else if (error.name === 'TimeoutError') reason = 'timeout';
        console.error(`[ecampus] failed stage=${stage} reason=${reason}`);
        throw error;
    } finally {
        if (browser) await browser.close();
    }
}

module.exports = { fetchEcampusAll };