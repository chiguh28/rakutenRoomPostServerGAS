import axios from "axios";
import { configManager } from './config';

export async function getRakutenRankingDataByGenre(
  genreId: string,
  page: number
) {
  const config = configManager.getConfig();
  const RAKUTEN_RANKING_URL = `https://app.rakuten.co.jp/services/api/IchibaItem/Ranking/20220601?format=json&genreId=${genreId}&page=${page}`;

  const apiKey = config.rakuten.apiKey.trim();
  console.log('APIキー:', apiKey);
  console.log(RAKUTEN_RANKING_URL);
  try {
    const response = await axios.get(RAKUTEN_RANKING_URL, {
      params: {
        applicationId: apiKey,
      },
      timeout: 20000, // 10秒タイムアウト
    });

    // 21件目まで返す.
    // return response.data.Items.slice(0, 21);
    return response.data.Items;
  } catch (error: any) {
    console.error(`楽天API呼び出しエラー (genreId: ${genreId}, page: ${page}):`, error.message);
    console.log('エラーのため空の結果を返します');
    return [];
  }
}

export const getRakutenRankingDataByKeyword = async (
  keyword: string,
  page: number
) => {
  const config = configManager.getConfig();
  const RAKUTEN_SEARCH_URL = `https://app.rakuten.co.jp/services/api/IchibaItem/Search/20220601?format=json&availability=1&orFlag=0&keyword=${keyword}&page=${page}`;

  const apiKey = config.rakuten.apiKey.trim();
  try {
    const response = await axios.get(RAKUTEN_SEARCH_URL, {
      params: {
        applicationId: apiKey,
      },
      timeout: 10000, // 10秒タイムアウト
    });

    return response.data.Items;
  } catch (error: any) {
    console.error(`楽天API検索エラー (keyword: ${keyword}, page: ${page}):`, error.message);
    console.log('エラーのため空の結果を返します');
    return [];
  }
};
