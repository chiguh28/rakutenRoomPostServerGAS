import puppeteer, { Page } from "puppeteer";
import os from "os";
import { configManager } from './config';

interface DeleteOptions {
  deleteCount?: number; // 削除する商品数（指定しない場合は全て）
  onProgress?: (deleted: number, total: number) => void; // 進捗コールバック
}

// 要素がクリック可能な状態になるまで待機する関数
const waitForClickable = async (page: Page, selector: string, timeout: number = 30000): Promise<boolean> => {
  const startTime = Date.now();

  while (Date.now() - startTime < timeout) {
    const isClickable = await page.evaluate((sel) => {
      const element = document.querySelector(sel);
      if (!element) return false;

      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);

      // 要素が表示されているか
      const isVisible = rect.width > 0 &&
                       rect.height > 0 &&
                       style.visibility !== 'hidden' &&
                       style.display !== 'none' &&
                       style.opacity !== '0';

      // 要素がビューポート内にあるか
      const isInViewport = rect.top >= 0 &&
                          rect.left >= 0 &&
                          rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
                          rect.right <= (window.innerWidth || document.documentElement.clientWidth);

      // pointer-eventsがnoneでないか
      const isInteractive = style.pointerEvents !== 'none';

      return isVisible && isInViewport && isInteractive;
    }, selector);

    if (isClickable) {
      return true;
    }

    await page.waitForTimeout(100);
  }

  return false;
};

// 「掲載終了商品を含む」チェックボックスをクリックするヘルパー関数
const clickEndedProductsCheckbox = async (page: Page) => {
  try {
    console.log("「掲載終了商品を含む」チェックボックスを探しています...");

    // 要素が存在するまで待機（最大30秒）
    await page.waitForSelector('label.container--3xTss', { visible: true, timeout: 30000 });
    console.log("label要素が見つかりました");

    // チェックボックスの状態を確認し、マーキング
    const checkboxInfo = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('label.container--3xTss'));
      const debugLogs: string[] = [];
      debugLogs.push(`[DEBUG] 見つかったlabel数: ${labels.length}`);

      const labelTexts: string[] = [];
      const targetLabel = labels.find(label => {
        const span = label.querySelector('span.text--3CGFn');
        const text = span?.textContent || '';
        labelTexts.push(text);
        return span && text.includes('掲載終了商品を含む');
      }) as HTMLElement;

      debugLogs.push(`[DEBUG] labelテキスト一覧: ${labelTexts.join(', ')}`);

      if (targetLabel) {
        const checkbox = targetLabel.querySelector('input.control--1krFx') as HTMLInputElement;
        if (checkbox) {
          const ariaChecked = checkbox.getAttribute('aria-checked');
          const wasChecked = ariaChecked === 'true';
          debugLogs.push(`[DEBUG] チェックボックス状態 - aria-checked: ${ariaChecked}, wasChecked: ${wasChecked}`);

          // label要素にユニークな属性を追加して後で特定できるようにする
          targetLabel.setAttribute('data-target-checkbox', 'true');

          return { found: true, wasChecked, debugLogs, ariaCheckedBefore: ariaChecked };
        } else {
          debugLogs.push('[DEBUG] input.control--1krFxが見つかりませんでした');
          return { found: false, wasChecked: false, debugLogs };
        }
      }
      debugLogs.push('[DEBUG] 対象のlabelが見つかりませんでした');
      return { found: false, wasChecked: false, debugLogs };
    });

    // デバッグログを出力
    if (checkboxInfo.debugLogs && checkboxInfo.debugLogs.length > 0) {
      checkboxInfo.debugLogs.forEach((log: string) => console.log(log));
    }

    if (!checkboxInfo.found) {
      console.log("警告: 「掲載終了商品を含む」チェックボックスが見つかりませんでした");

      // デバッグ用: ページのHTML構造を調査
      const debugInfo = await page.evaluate(() => {
        const allLabels = Array.from(document.querySelectorAll('label'));
        return {
          totalLabels: allLabels.length,
          labelsWithClass: allLabels.filter(l => l.className).map(l => ({
            className: l.className,
            text: l.textContent?.trim().substring(0, 50)
          }))
        };
      });
      console.log('[DEBUG] ページ内のlabel情報:', JSON.stringify(debugInfo, null, 2));
      return;
    }

    if (checkboxInfo.wasChecked) {
      console.log("「掲載終了商品を含む」チェックボックスは既に有効です");
      return;
    }

    console.log("「掲載終了商品を含む」チェックボックスをクリックします...");

    // 要素がクリック可能になるまで待機
    console.log("要素がクリック可能になるまで待機中...");
    const isClickable = await waitForClickable(page, 'label[data-target-checkbox="true"]', 30000);

    if (!isClickable) {
      console.log("✗ 要素がクリック可能な状態になりませんでした");
      return;
    }

    console.log("✓ 要素がクリック可能な状態になりました");

    // スクロールせずにクリックする方法を試す
    // console.log("[方法1] スクロールなしで座標クリックを試します...");

    // // まず現在の座標を取得
    // const initialBoundingBox = await page.$eval('label[data-target-checkbox="true"]', (el) => {
    //   const rect = el.getBoundingClientRect();
    //   return {
    //     x: rect.left + rect.width / 2,
    //     y: rect.top + rect.height / 2,
    //     rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
    //   };
    // });

    // console.log(`[DEBUG] クリック座標: x=${initialBoundingBox.x}, y=${initialBoundingBox.y}`);
    // console.log(`[DEBUG] 要素の位置: ${JSON.stringify(initialBoundingBox.rect)}`);

    // // クリックを実行
    // await page.mouse.click(initialBoundingBox.x, initialBoundingBox.y);
    // console.log("[方法1] マウスクリックを実行しました");

    // await page.waitForTimeout(5000);

    // let state1 = await page.evaluate(() => {
    //   const labels = Array.from(document.querySelectorAll('label.container--3xTss'));
    //   const targetLabel = labels.find(label => {
    //     const span = label.querySelector('span.text--3CGFn');
    //     return span && span.textContent?.includes('掲載終了商品を含む');
    //   });
    //   if (targetLabel) {
    //     const checkbox = targetLabel.querySelector('input.control--1krFx') as HTMLInputElement;
    //     return checkbox ? checkbox.getAttribute('aria-checked') : null;
    //   }
    //   return null;
    // });

    // if (state1 === 'true') {
    //   console.log("✓ [方法1] チェックボックスが有効になりました");
    //   return;
    // }

    // console.log(`[方法1] 状態: ${state1} - 次の方法を試します`);
    
    // 方法2: page.click()を使用
    console.log("[方法2] page.click()でクリックを試します...");
    try {
      await page.click('label[data-target-checkbox="true"]');
      console.log("[方法2] page.click()を実行しました");

      await page.waitForTimeout(2000);

      let state2 = await page.evaluate(() => {
        const labels = Array.from(document.querySelectorAll('label.container--3xTss'));
        const targetLabel = labels.find(label => {
          const span = label.querySelector('span.text--3CGFn');
          return span && span.textContent?.includes('掲載終了商品を含む');
        });
        if (targetLabel) {
          const checkbox = targetLabel.querySelector('input.control--1krFx') as HTMLInputElement;
          return checkbox ? checkbox.getAttribute('aria-checked') : null;
        }
        return null;
      });

      if (state2 === 'true') {
        console.log("✓ [方法2] チェックボックスが有効になりました");
        return;
      }

      console.log(`[方法2] 状態: ${state2} - 次の方法を試します`);
    } catch (error) {
      console.error("[方法2] エラー:", error);
    }

    // 方法3: input要素を直接クリック
    console.log("[方法3] input要素を直接クリックします...");
    const clicked = await page.evaluate(() => {
      const labels = Array.from(document.querySelectorAll('label.container--3xTss'));
      const targetLabel = labels.find(label => {
        const span = label.querySelector('span.text--3CGFn');
        return span && span.textContent?.includes('掲載終了商品を含む');
      });
      if (targetLabel) {
        const checkbox = targetLabel.querySelector('input.control--1krFx') as HTMLInputElement;
        if (checkbox) {
          checkbox.click();
          return true;
        }
      }
      return false;
    });

    if (clicked) {
      await page.waitForTimeout(10000);

      let state3 = await page.evaluate(() => {
        const labels = Array.from(document.querySelectorAll('label.container--3xTss'));
        const targetLabel = labels.find(label => {
          const span = label.querySelector('span.text--3CGFn');
          return span && span.textContent?.includes('掲載終了商品を含む');
        });
        if (targetLabel) {
          const checkbox = targetLabel.querySelector('input.control--1krFx') as HTMLInputElement;
          return checkbox ? checkbox.getAttribute('aria-checked') : null;
        }
        return null;
      });

      if (state3 === 'true') {
        console.log("✓ [方法3] チェックボックスが有効になりました");
        return;
      }

      console.log(`[方法3] 状態: ${state3}`);
    }

    console.log(`✗ すべての方法で失敗しました。`)

  } catch (error) {
    console.error("チェックボックスの操作中にエラーが発生しました:", error);
  }
};

const deleteRoomProducts = async (options: DeleteOptions = {}) => {
  console.log("商品削除を開始します: " + new Date().toLocaleString());

  const config = configManager.getConfig();
  const userId = config.rakuten.userId;
  const password = config.rakuten.userPassword;

  const headlessMode = config.puppeteer.headless ? "new" : false;
  console.log('Using headless mode:', headlessMode);

  const browser = await puppeteer.launch({
    headless: headlessMode
  });

  try {
    const page = await browser.newPage();
    const userAgent = getUserAgent();
    await page.setUserAgent(userAgent);

    // 楽天ROOMのトップページにアクセス（ログインページに自動リダイレクトされる）
    await page.goto("https://room.rakuten.co.jp/items", { waitUntil: 'networkidle2',timeout: 100000 });
    console.log("楽天ROOMにアクセスしました");

    // アカウント登録/ログインボタンをクリック
    console.log("ログイン処理を開始します");
    await page.waitForSelector("a.signUp-loginBtn", { visible: true });
    await page.click("a.signUp-loginBtn");
    console.log("ログインボタンをクリックしました");

    // ログイン処理 - Step 1: ユーザーID入力
    await page.waitForSelector("#user_id", { visible: true,timeout: 100000 });
    await page.type("#user_id", userId);

    // 次へボタンをクリック
    await page.waitForSelector("#cta001", { visible: true ,timeout: 100000});
    await page.click("#cta001");

    // Step 2: パスワード入力
    await page.waitForSelector("#password_current", { visible: true,timeout: 100000 });
    await page.type("#password_current", password);

    // 次へボタンをクリック
    await page.waitForSelector("#cta011", { visible: true,timeout: 100000 });
    await page.click("#cta011");

    // ログイン後のページ遷移を待つ
    await page.waitForNavigation({ waitUntil: 'networkidle2',timeout: 100000 });
    // await page.waitForSelector('.container--1S0QH', { visible: true, timeout: 100000 });
    console.log("ログインが完了しました")

    // メニューが表示されるまで待機
    await page.waitForSelector('ul.menu li.my-room a', { visible: true, timeout: 300000 });
    console.log("メニューが表示されました");

    // my ROOMリンク（ul.menuの4番目のli.my-room内のaタグ）をクリックしてマイページに移動
    const myRoomClicked = await page.evaluate(() => {
      const myRoomLink = document.querySelector('ul.menu li.my-room a') as HTMLElement;

      if (myRoomLink) {
        myRoomLink.click();
        return true;
      }

      return false;
    });

    if (!myRoomClicked) {
      throw new Error("my ROOMリンクが見つかりませんでした");
    }

    console.log("my ROOMボタンをクリックしました");
    await page.waitForNavigation({ waitUntil: 'networkidle2' ,timeout: 100000 });

    console.log("マイコレクションページに移動しました: " + page.url());

    // マイコレクションページのURLを保存（削除後に戻るため）
    const myCollectionUrl = page.url();

    // ページが読み込まれるまで待機
    await page.waitForTimeout(2000);

    // 「掲載終了商品を含む」チェックボックスをクリック
    await clickEndedProductsCheckbox(page);

    // 削除対象数を決定
    const deleteCount = options.deleteCount || Infinity; // 全削除の場合はInfinity

    let deletedCount = 0;

    console.log(`最大${deleteCount === Infinity ? '全て' : deleteCount}件の商品を削除します`);

    // 商品を1つずつ削除（常に最初の商品を削除し、削除後にページを再読み込み）
    while (deletedCount < deleteCount) {
      try {
        // ページをリロードして最新の商品リストを取得
        if (deletedCount > 0) {
          try {
            await page.goto(myCollectionUrl, {
              waitUntil: 'domcontentloaded', // networkidle2より緩い条件に変更
              timeout: 100000
            });
          } catch (gotoError: any) {
            // ERR_ABORTEDの場合は無視（ページ遷移は成功している可能性が高い）
            if (gotoError.message && gotoError.message.includes('ERR_ABORTED')) {
              console.log("ナビゲーションが中断されましたが、処理を続行します");
            } else {
              throw gotoError; // その他のエラーは再スロー
            }
          }
          await page.waitForTimeout(2000);

          // ページリロード後もチェックボックスをクリック
          await clickEndedProductsCheckbox(page);
        }

        // 現在の商品数を確認
        const currentProductCount = await page.evaluate(() => {
          const productElements = document.querySelectorAll('.container--JAywt.collect--3N1ip');
          return productElements.length;
        });

        if (currentProductCount === 0) {
          console.log("削除する商品がなくなりました");
          break;
        }

        console.log(`商品 ${deletedCount + 1} を削除中... (残り: ${currentProductCount}件)`);

        // 最初の商品のリンクをクリックして詳細ページに移動
        const productExists = await page.evaluate(() => {
          const productContainers = document.querySelectorAll('.container--JAywt.collect--3N1ip');
          if (productContainers.length === 0) return false;

          const firstProduct = productContainers[0];
          const linkElement = firstProduct.querySelector('a.link-image--2kguM');
          return !!linkElement;
        });

        if (!productExists) {
          console.log("商品が見つかりませんでした。終了します。");
          break;
        }

        // ナビゲーションとクリックを同時に待機
        await Promise.all([
          page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 100000 }),
          page.click('.container--JAywt.collect--3N1ip a.link-image--2kguM')
        ]);
        console.log(`商品詳細ページに移動しました: ${page.url()}`);

        // 詳細ページで削除ボタンを探す
        const deleteButtonExists = await page.evaluate(() => {
          const deleteButton = document.querySelector('button[aria-label="削除"]');
          if (deleteButton) return true;

          // フォールバック: テキストで「削除」を含むボタンを探す
          const allButtons = Array.from(document.querySelectorAll('button'));
          const deleteBtn = allButtons.find(btn => {
            const text = btn.textContent?.trim() || '';
            const ariaLabel = btn.getAttribute('aria-label') || '';
            return text === '削除' || ariaLabel === '削除';
          });

          return !!deleteBtn;
        });

        if (!deleteButtonExists) {
          console.log("削除ボタンが見つかりませんでした。スキップします。");
          try {
            await page.goto(myCollectionUrl, {
              waitUntil: 'domcontentloaded',
              timeout: 100000
            });
          } catch (gotoError: any) {
            if (gotoError.message && gotoError.message.includes('ERR_ABORTED')) {
              console.log("ナビゲーションが中断されましたが、処理を続行します");
            } else {
              throw gotoError;
            }
          }
          await page.waitForTimeout(2000);

          // ページに戻った後もチェックボックスをクリック
          await clickEndedProductsCheckbox(page);
          continue;
        }

        // ダイアログのハンドラーを設定
        page.once('dialog', async (dialog) => {
          console.log('ダイアログが表示されました:', dialog.message());
          await dialog.accept();
        });

        // 削除ボタンをクリック
        await page.click('button[aria-label="削除"]');
        console.log("削除ボタンをクリックしました");
        await page.waitForTimeout(3000); // 削除処理の完了を待つ

        deletedCount++;
        console.log(`商品を削除しました (${deletedCount}件)`);

        // 進捗コールバック
        if (options.onProgress) {
          options.onProgress(deletedCount, deleteCount === Infinity ? currentProductCount : deleteCount);
        }

      } catch (error) {
        console.error(`商品削除中にエラーが発生しました:`, error);
        // エラーが発生した場合、マイコレクションページに戻って続行
        try {
          try {
            await page.goto(myCollectionUrl, {
              waitUntil: 'domcontentloaded',
              timeout: 100000
            });
          } catch (gotoError: any) {
            if (gotoError.message && gotoError.message.includes('ERR_ABORTED')) {
              console.log("ナビゲーションが中断されましたが、処理を続行します");
            } else {
              throw gotoError;
            }
          }
          await page.waitForTimeout(2000);

          // エラー後にページに戻った時もチェックボックスをクリック
          await clickEndedProductsCheckbox(page);
        } catch (navError) {
          console.error("ページの再読み込みに失敗しました。処理を終了します:", navError);
          break;
        }
      }
    }

    console.log(`削除処理が完了しました: ${deletedCount}件を削除`);
    await browser.close();

    return { deleted: deletedCount, total: deletedCount };

  } catch (error) {
    console.error("削除処理中にエラーが発生しました:", error);
    await browser.close();
    throw error;
  }
};

const getUserAgent = (): string => {
  const platform = os.platform();
  switch (platform) {
    case "win32": // Windows
      return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
    case "darwin": // macOS
      return "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36";
    case "linux": // Linux
      return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
    default:
      return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/110.0.0.0 Safari/537.36";
  }
};

export default deleteRoomProducts;
