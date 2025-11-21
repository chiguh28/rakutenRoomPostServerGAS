import puppeteer, { Page } from 'puppeteer';
import os from 'os';
import { configManager } from '../config';
import { logger } from '../utils/logger';

export class GasService {

    /**
     * GASからのリクエストで商品を投稿する
     * @param url 投稿画面URL (楽天の投稿用URL)
     * @param text 投稿文章
     * @returns 投稿した商品のURL
     */
    async postFromGas(url: string, text: string): Promise<string> {
        logger.info('GAS投稿処理開始', { url });

        const config = configManager.getConfig();
        const userId = config.rakuten.userId;
        const password = config.rakuten.userPassword;
        const headlessMode = config.puppeteer.headless ? "new" : false;

        const browser = await puppeteer.launch({
            headless: headlessMode,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });

        try {
            const page = await browser.newPage();
            await page.setUserAgent(this.getUserAgent());

            // 1. ログインして投稿画面を開く
            await this.login(page, userId, password);

            // 投稿画面URLに移動
            logger.info('投稿画面に移動します', { url });
            await page.goto(url, { waitUntil: 'domcontentloaded' });

            // 2. 投稿文章を貼り付けて投稿
            await page.waitForSelector("#collect-content", { visible: true, timeout: 30000 });

            // 既存のテキストがある場合はクリアするか、そのまま追記するか。
            // 通常は空のはずだが、念のためクリアしてから入力
            await page.evaluate(() => {
                const el = document.querySelector("#collect-content") as HTMLTextAreaElement;
                if (el) el.value = '';
            });

            await page.type("#collect-content", text, { delay: 10 });

            // 完了ボタンをクリック
            await page.waitForSelector("button", { visible: true });
            const buttonToClick = await page.$x("//button[contains(., '完了')]");

            if (buttonToClick.length > 0) {
                // @ts-ignore
                await buttonToClick[0].click();
                logger.info('完了ボタンをクリックしました');
                await page.waitForTimeout(3000); // 投稿完了待ち
            } else {
                throw new Error('完了ボタンが見つかりませんでした');
            }

            // 3. my ROOMに戻って一番最初の商品URLを取得
            logger.info('my ROOMに移動して投稿した商品のURLを取得します');

            // メニューからmy ROOMへ移動
            await page.waitForSelector('ul.menu li.my-room a', { visible: true, timeout: 30000 });

            // クリックして移動
            await Promise.all([
                page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 }),
                page.click('ul.menu li.my-room a')
            ]);

            // 最初の商品を取得
            await page.waitForSelector('.container--JAywt.collect--3N1ip', { visible: true, timeout: 30000 });

            const postedProductUrl = await page.evaluate(() => {
                const firstProduct = document.querySelector('.container--JAywt.collect--3N1ip');
                if (!firstProduct) return null;

                const link = firstProduct.querySelector('a.link-image--2kguM');
                return link ? (link as HTMLAnchorElement).href : null;
            });

            if (!postedProductUrl) {
                throw new Error('投稿した商品のURLが取得できませんでした');
            }

            logger.info('投稿完了', { postedProductUrl });
            return postedProductUrl;

        } catch (error) {
            logger.error('GAS投稿処理エラー', error);
            throw error;
        } finally {
            await browser.close();
        }
    }

    /**
     * GASからのリクエストで商品を削除する
     * @param productUrl 削除対象の商品URL (my ROOMの詳細ページURL)
     */
    async deleteFromGas(productUrl: string): Promise<void> {
        logger.info('GAS削除処理開始', { productUrl });

        const config = configManager.getConfig();
        const userId = config.rakuten.userId;
        const password = config.rakuten.userPassword;
        const headlessMode = config.puppeteer.headless ? "new" : false;

        const browser = await puppeteer.launch({
            headless: headlessMode,
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });

        try {
            const page = await browser.newPage();
            await page.setUserAgent(this.getUserAgent());

            // 1. ログイン
            await this.login(page, userId, password);

            // 2. 削除対象の商品ページを開く
            logger.info('商品ページに移動します', { productUrl });
            await page.goto(productUrl, { waitUntil: 'networkidle2', timeout: 60000 });

            // 3. 削除処理を実行
            // 削除ボタンを探す (deleteRoomProducts.tsのロジックを参考)
            const deleteButtonExists = await page.evaluate(() => {
                const deleteButton = document.querySelector('button[aria-label="削除"]');
                if (deleteButton) return true;

                const allButtons = Array.from(document.querySelectorAll('button'));
                const deleteBtn = allButtons.find(btn => {
                    const text = btn.textContent?.trim() || '';
                    const ariaLabel = btn.getAttribute('aria-label') || '';
                    return text === '削除' || ariaLabel === '削除';
                });

                return !!deleteBtn;
            });

            if (!deleteButtonExists) {
                throw new Error('削除ボタンが見つかりませんでした。自分の商品ではないか、既に削除されている可能性があります。');
            }

            // ダイアログのハンドラーを設定
            page.once('dialog', async (dialog) => {
                logger.info('削除確認ダイアログが表示されました', { message: dialog.message() });
                await dialog.accept();
            });

            // 削除ボタンをクリック
            await page.click('button[aria-label="削除"]');
            logger.info('削除ボタンをクリックしました');

            await page.waitForTimeout(3000); // 削除完了待ち

            logger.info('削除完了');

        } catch (error) {
            logger.error('GAS削除処理エラー', error);
            throw error;
        } finally {
            await browser.close();
        }
    }

    private async login(page: Page, userId: string, password: string): Promise<void> {
        logger.info('ログイン処理開始');

        // ログインページへ (直接ログインURLに行くか、トップから行くか。既存はトップから)
        await page.goto("https://room.rakuten.co.jp/items", { waitUntil: 'networkidle2', timeout: 60000 });

        // 既にログイン済みかチェック（クッキーが残っている場合など）
        const isAlreadyLoggedIn = await page.evaluate(() => {
            return !!document.querySelector('ul.menu li.my-room');
        });

        if (isAlreadyLoggedIn) {
            logger.info('既にログイン済みです');
            return;
        }

        // アカウント登録/ログインボタンをクリック
        const loginBtnExists = await page.$("a.signUp-loginBtn");
        if (loginBtnExists) {
            await page.click("a.signUp-loginBtn");
        } else {
            // ログインボタンがない場合、ログイン画面にいるか確認
            const isLoginPage = await page.$("#user_id");
            if (!isLoginPage) {
                // ログインボタンもなく、ログイン画面でもない場合、ログイン済みとみなすかエラーにするか
                // ここではとりあえず進む
                logger.warn('ログインボタンが見つかりませんでしたが、処理を続行します');
            }
        }

        // ユーザーID入力
        try {
            await page.waitForSelector("#user_id", { visible: true, timeout: 10000 });
            await page.type("#user_id", userId);
            await page.click("#cta001");

            // パスワード入力
            await page.waitForSelector("#password_current", { visible: true, timeout: 10000 });
            await page.type("#password_current", password);
            await page.click("#cta011");

            // ログイン完了待ち
            await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 60000 });
            logger.info('ログイン成功');
        } catch (e) {
            // 既にログイン済みなどでセレクタが見つからない場合は無視して進む手もあるが、
            // ここではエラーログを出して再スロー
            logger.error('ログイン中にエラーが発生しました', e);
            throw e;
        }
    }

    private getUserAgent(): string {
        const platform = os.platform();
        switch (platform) {
            case "win32":
                return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
            case "darwin":
                return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36";
            case "linux":
                return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
            default:
                return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
        }
    }
}

export default new GasService();
