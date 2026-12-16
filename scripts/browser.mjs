import {chromium} from 'playwright';

export async function localBrowser() {
  const executablePath = process.env.CHROMIUM_PATH || undefined;
  const browser = await chromium.launch({ executablePath, headless: true });
  return browser;
}
