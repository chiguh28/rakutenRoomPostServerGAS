import scrapeWebsite from "./scrapeWebsite";
import StopController from "./StopController";

async function postRakutenRoom(elements: any) {
  const stopController = StopController.getInstance();

  console.log(`投稿処理開始: ${elements.length}件の商品を処理予定`);

  for (let i = 0; i < elements.length; i++) {
    const element = elements[i];

    // 停止要求チェック
    if (stopController.isStopRequested()) {
      console.log(`投稿処理を停止します (${i + 1}/${elements.length}件目で停止)`);
      break;
    }

    try {
      const { catchcopy, itemName, itemCode } = element.Item;

      console.log("-----------------------------------------------");
      console.log(`商品 ${i + 1}/${elements.length}: ${itemName}`);
      const url = `https://room.rakuten.co.jp/mix?itemcode=${itemCode}&scid=we_room_upc60`;
      console.log(url);

      // 停止要求チェック
      if (stopController.isStopRequested()) {
        console.log(`投稿処理を停止します (商品投稿前、${i + 1}/${elements.length}件目)`);
        break;
      }

      const posted = await scrapeWebsite(url, catchcopy, itemName);
      if (posted) {
        console.log('投稿完了。1分間待機中...');
        const waitCompleted = await stopController.interruptibleDelay(60000);

        if (!waitCompleted) {
          console.log('待機中に停止要求を受信したため、投稿処理を停止します');
          break;
        }
      } else {
        console.log('投稿をスキップしました');
      }
    } catch (error) {
      console.error("Error:", error);
    }
  }
}

export default postRakutenRoom;
