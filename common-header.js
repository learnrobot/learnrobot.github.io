/* =========================================================
   LearnRobot 공통 헤더 & 통합 모바일 메뉴 (common-header.js)
   ========================================================= */
document.addEventListener('DOMContentLoaded', () => {
    const mount = document.getElementById('common-header');
    if (!mount) return;

    // 1. 5개 페이지 메뉴 (여기서 수정하면 연결된 모든 페이지에 한 번에 반영됩니다)
    const NAV_ITEMS = [
        { name: 'Meet the Robots', href: 'index.html',           color: '#FFFB03' },
        { name: 'Robotics Tour',   href: 'robotics_tour.html',   color: '#00ff88' },
        { name: 'Robotics 101',    href: 'robotics_101.html',    color: '#b052ff' },
        { name: 'Industry Portal', href: 'industry_portal.html', color: '#ff8c00' },
        { name: 'Latest News',     href: 'news.html',            color: '#00d2ff' }
    ];

    const currentFile = window.location.pathname.split('/').pop() || 'index.html';
    const showLang = mount.dataset.lang !== 'false';
    const showHof = mount.dataset.hof === 'true';
    const showSearch = mount.dataset.search === 'true';
    const drawerMode = mount.dataset.drawer || 'common';
    const adSlot = mount.dataset.adSlot || '2262766753';

    const drawerLinksHTML = NAV_ITEMS.map(item => {
        const isActive = currentFile === item.href ? 'active' : '';
        return `<a href="${item.href}" class="lr-drawer-link ${isActive}" style="--item-color:${item.color}">${item.name}</a>`;
    }).join('');

    // 페이지 전용 목차(Robotics 101 챕터, Robotics Tour 1~10번 랩 등) 자동 포함
    let tocHTML = '';
    const pageTocBtns = document.querySelectorAll('aside .category-group .category-btn');
    if (pageTocBtns.length > 0) {
        const tocItems = Array.from(pageTocBtns).map(btn => {
            const onclickAttr = btn.getAttribute('onclick') || '';
            const label = btn.textContent.trim().replace(/\s+/g, ' ');
            return `<button type="button" class="lr-drawer-toc-btn" onclick="${onclickAttr}; window.closeCommonDrawer();">${label}</button>`;
        }).join('');
        tocHTML = `
            <div class="lr-drawer-section-title">On This Page</div>
            <div class="lr-drawer-toc">${tocItems}</div>
        `;
    }

    const hofHTML = showHof ? `
        <button type="button" class="lang-btn lr-hof-btn" onclick="openRobotWiki()" title="Hall of Fame">
            <i class="fas fa-book"></i>
            <span class="lr-hof-label notranslate">Hall of Fame</span>
        </button>
    ` : '';

    const langHTML = showLang ? `
        <div class="lang-wrapper">
            <button type="button" class="lang-btn" onclick="toggleLanguageMenu()" title="Select Language">
                <i class="fas fa-globe"></i>
                <span class="lang-current notranslate">EN</span>
            </button>
            <div id="lang-dropdown" class="lang-dropdown">
                <a href="#" onclick="changeLanguage('en'); return false;"><span class="fi fi-us"></span> English</a>
                <a href="#" onclick="changeLanguage('zh-CN'); return false;"><span class="fi fi-cn"></span> Chinese</a>
                <a href="#" onclick="changeLanguage('ko'); return false;"><span class="fi fi-kr"></span> Korean</a>
                <a href="#" onclick="changeLanguage('ja'); return false;"><span class="fi fi-jp"></span> Japanese</a>
                <a href="#" onclick="changeLanguage('es'); return false;"><span class="fi fi-es"></span> Spanish</a>
                <a href="#" onclick="changeLanguage('fr'); return false;"><span class="fi fi-fr"></span> French</a>
                <a href="#" onclick="changeLanguage('de'); return false;"><span class="fi fi-de"></span> German</a>
                <a href="#" onclick="changeLanguage('pt'); return false;"><span class="fi fi-pt"></span> Portuguese</a>
                <a href="#" onclick="changeLanguage('it'); return false;"><span class="fi fi-it"></span> Italian</a>
                <a href="#" onclick="changeLanguage('ru'); return false;"><span class="fi fi-ru"></span> Russian</a>
            </div>
        </div>
    ` : '';

    const searchHTML = showSearch ? `
        <div class="search-container lr-header-search">
            <input type="text" id="searchInput" placeholder="find robots" onkeyup="searchLinks()" class="search-input">
            <i class="fas fa-search search-icon"></i>
        </div>
    ` : '';

    // 2. 상단 공통 헤더 렌더링
    mount.innerHTML = `
        <header class="lr-common-header${showSearch ? ' has-search' : ''}">
            <div class="lr-left-area">
                <a href="index.html" class="lr-logo">
                    <img src="image/favicon.png" alt="Logo" class="lr-logo-img">
                    <div class="lr-logo-text">
                        <span class="lr-learn">LEARN</span>
                        <span class="lr-robot">ROBOT</span>
                    </div>
                </a>
                ${searchHTML}
            </div>

            <div class="lr-ad-zone">
                <ins class="adsbygoogle"
                     style="display:inline-block; width:728px; height:90px;"
                     data-ad-client="ca-pub-2674022896970936"
                     data-ad-slot="${adSlot}"></ins>
            </div>

            <div class="lr-right-area">
                ${hofHTML}
                ${langHTML}
                <div class="lr-sns-icons">
                    <div class="lr-drive-wrap">
                        <a href="https://drivebeforeyougo.com" target="_blank" rel="noopener noreferrer" aria-label="Drive before you go">
                            <i class="fas fa-car"></i>
                        </a>
                        <div class="lr-drive-tooltip">Drive before you go</div>
                    </div>
                    <div class="lr-email-wrap">
                        <a href="#" onclick="lrCopyEmail(event)" aria-label="Copy Email">
                            <i class="fas fa-envelope"></i>
                        </a>
                        <div class="lr-email-tooltip">click to copy</div>
                    </div>
                    <a href="https://www.instagram.com/learnrobot" target="_blank" title="Instagram">
                        <i class="fab fa-instagram"></i>
                    </a>
                    <a href="https://x.com/learnrobot" target="_blank" title="X (Twitter)">
                        <i class="fab fa-x-twitter"></i>
                    </a>
                </div>
                <button type="button" class="lr-hamburger-btn" id="lrHamburgerBtn" aria-label="Open Menu">
                    <i class="fas fa-bars"></i>
                </button>
            </div>
        </header>
    `;

    // PC 화면일 때만 728x90 애드센스 실행
    const minAdWidth = showSearch ? 1380 : 1200;
    if (window.innerWidth > minAdWidth) {
        try {
            (window.adsbygoogle = window.adsbygoogle || []).push({});
        } catch (e) {}
    }

    // 3 & 4. 우측 슬라이드 햄버거 메뉴 생성 및 제어
    const btn = document.getElementById('lrHamburgerBtn');
    if (drawerMode === 'sidebar') {
        btn.addEventListener('click', () => {
            if (typeof window.toggleSidebar === 'function') window.toggleSidebar();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && typeof window.closeSidebar === 'function') window.closeSidebar();
        });
    } else {
        const drawerWrapper = document.createElement('div');
        drawerWrapper.innerHTML = `
            <div class="lr-drawer-backdrop" id="lrDrawerBackdrop"></div>
            <div class="lr-drawer-panel" id="lrDrawerPanel">
                <button type="button" class="lr-drawer-close" id="lrDrawerClose" aria-label="Close Menu">
                    <i class="fas fa-times"></i>
                </button>
                <nav class="lr-drawer-nav">${drawerLinksHTML}</nav>
                ${tocHTML}
                <div class="lr-drawer-sns">
                    <div class="lr-drive-wrap">
                        <a href="https://drivebeforeyougo.com" target="_blank" rel="noopener noreferrer" aria-label="Drive before you go">
                            <i class="fas fa-car"></i>
                        </a>
                        <div class="lr-drive-tooltip">Drive before you go</div>
                    </div>
                    <div class="lr-email-wrap">
                        <a href="#" onclick="lrCopyEmail(event)" aria-label="Copy Email">
                            <i class="fas fa-envelope"></i>
                        </a>
                        <div class="lr-email-tooltip">click to copy</div>
                    </div>
                    <a href="https://www.instagram.com/learnrobot" target="_blank" title="Instagram"><i class="fab fa-instagram"></i></a>
                    <a href="https://x.com/learnrobot" target="_blank" title="X (Twitter)"><i class="fab fa-x-twitter"></i></a>
                </div>
            </div>
        `;
        document.body.appendChild(drawerWrapper);

        const panel = document.getElementById('lrDrawerPanel');
        const backdrop = document.getElementById('lrDrawerBackdrop');
        const closeBtn = document.getElementById('lrDrawerClose');

        window.openCommonDrawer = () => {
            panel.classList.add('open');
            backdrop.classList.add('open');
        };
        window.closeCommonDrawer = () => {
            panel.classList.remove('open');
            backdrop.classList.remove('open');
        };

        btn.addEventListener('click', window.openCommonDrawer);
        closeBtn.addEventListener('click', window.closeCommonDrawer);
        backdrop.addEventListener('click', window.closeCommonDrawer);
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') window.closeCommonDrawer();
        });
    }

    // 5. 이메일 복사 기능 (PC 헤더 + 햄버거 메뉴 공통, 로컬 file:// 환경 포함)
    window.lrCopyEmail = (event) => {
        event.preventDefault();
        const email = 'learnrobot@learnrobot.com';
        const wrap = event.currentTarget.closest('.lr-email-wrap');
        const tooltip = wrap ? wrap.querySelector('.lr-email-tooltip') : null;

        const onCopied = () => {
            if (!tooltip) return;
            tooltip.innerText = 'Copied!';
            tooltip.classList.add('copied');
            clearTimeout(tooltip._timer);
            tooltip._timer = setTimeout(() => {
                tooltip.innerText = 'click to copy';
                tooltip.classList.remove('copied');
            }, 2000);
        };

        const fallbackCopy = () => {
            const textarea = document.createElement('textarea');
            textarea.value = email;
            textarea.style.cssText = 'position:fixed;left:-9999px;opacity:0;';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
            onCopied();
        };

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(email).then(onCopied).catch(fallbackCopy);
        } else {
            fallbackCopy();
        }
    };

    // 6. 구글 번역(EN) 버튼 연동
    if (showLang) {
        const LANG_LABELS = { 'zh-CN': 'ZH' };

        window.toggleLanguageMenu = () => {
            const menu = document.getElementById('lang-dropdown');
            const langBtn = document.querySelector('#common-header .lang-wrapper .lang-btn');
            if (menu) menu.classList.toggle('show');
            if (langBtn) langBtn.classList.toggle('active');
        };

        window.changeLanguage = (langCode) => {
            const menu = document.getElementById('lang-dropdown');
            const langBtn = document.querySelector('#common-header .lang-wrapper .lang-btn');
            if (menu) menu.classList.remove('show');
            if (langBtn) langBtn.classList.remove('active');

            const select = document.querySelector('.goog-te-combo');
            if (select) {
                select.value = langCode;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                const span = document.querySelector('#common-header .lang-current');
                if (span) span.innerText = LANG_LABELS[langCode] || langCode.toUpperCase();
            }
        };

        window.addEventListener('click', (e) => {
            const wrapper = document.querySelector('#common-header .lang-wrapper');
            if (wrapper && !wrapper.contains(e.target)) {
                const menu = document.getElementById('lang-dropdown');
                const langBtn = document.querySelector('#common-header .lang-wrapper .lang-btn');
                if (menu) menu.classList.remove('show');
                if (langBtn) langBtn.classList.remove('active');
            }
        });

        // 구글 번역 위젯 마운트 보장
        if (!document.getElementById('google_translate_element')) {
            const gtDiv = document.createElement('div');
            gtDiv.id = 'google_translate_element';
            gtDiv.style.cssText = 'position:absolute;bottom:0;left:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
            document.body.appendChild(gtDiv);
        }

        if (window.google && window.google.translate && window.google.translate.TranslateElement && !document.querySelector('.goog-te-combo')) {
            new window.google.translate.TranslateElement({
                pageLanguage: 'en',
                includedLanguages: 'en,ko,ja,zh-CN,es,fr,de,ru,pt,it',
                autoDisplay: false
            }, 'google_translate_element');
        } else if (!document.querySelector('script[src*="translate_a/element.js"]')) {
            window.googleTranslateElementInit = () => {
                new google.translate.TranslateElement({
                    pageLanguage: 'en',
                    includedLanguages: 'en,ko,ja,zh-CN,es,fr,de,ru,pt,it',
                    autoDisplay: false
                }, 'google_translate_element');
            };
            const gtScript = document.createElement('script');
            gtScript.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
            document.body.appendChild(gtScript);
        }
    }
});