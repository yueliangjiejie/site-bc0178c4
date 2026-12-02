import type { CSSProperties } from "react";

/* The photographs lib/site-config.json's asset plan binds to each page
   (`assetPlan`). They sit below the tool and the copy, never above it: the
   tool is the first screen, these give the rest of the page something to
   land on. Every one is a real Pexels photo with its photographer and source
   page named, as the licence asks. */

export type Shot = {
  src: string;
  alt: string;
  caption: string;
  credit: string;
  sourcePage: string;
  width: number;
  height: number;
};

export const SHOTS: Record<string, Shot[]> = {
  "/": [
    {
      src: "/images/hero-desk-quotes.png",
      alt: "一只手按着桌面上的黑色计算器，旁边摊着工程图纸和写满数字的记事本",
      caption:
        "开账号之前先把两条路线摆在同一张纸上：SaaS 的月费、自建的主机与主题，一行一行核过去。",
      credit: "RDNE Stock project / Pexels",
      sourcePage:
        "https://www.pexels.com/photo/a-close-up-shot-of-a-person-using-a-calculator-5921494/",
      width: 1880,
      height: 1253,
    },
    {
      src: "/images/answer-source-lines.jpg",
      alt: "一支黑色签字笔放在印着一行行数字的表格上",
      caption:
        "账单里每一行都写着来源网址和取数日期，报价时照着一行行对回原页。",
      credit: "cottonbro studio / Pexels",
      sourcePage:
        "https://www.pexels.com/photo/photograph-of-a-black-pen-on-top-of-a-white-paper-7013904/",
      width: 867,
      height: 1300,
    },
    {
      src: "/images/example-two-ways.jpg",
      alt: "两个人隔着桌子各看一份报表，一份在纸上，一份是平板上的预算看板",
      caption:
        "同一次测算出两份账单：一份 SaaS，一份自建，差额写在对折的折缝上。",
      credit: "Tiger Lily / Pexels",
      sourcePage: "https://www.pexels.com/photo/two-people-holding-documents-7109240/",
      width: 1880,
      height: 1253,
    },
    {
      src: "/images/limits-orders-parcel.jpg",
      alt: "一个人在明亮的房间里给纸箱封箱，身后的衣架上挂着衣服",
      caption:
        "月订单决定卡费这一行：单量越多，两条路线被每单固定费拉开的差额越明显。",
      credit: "Nataliya Vaitkevich / Pexels",
      sourcePage:
        "https://www.pexels.com/photo/woman-in-blue-tank-top-holding-brown-cardboard-box-8939788/",
      width: 1880,
      height: 1253,
    },
  ],
  "/payment-fees/": [
    {
      src: "/images/fees-card-terminal.jpg",
      alt: "双手在木桌上按动一台黑色的银行卡终端",
      caption:
        "每单被扣的费率就写在这台终端的结算单上：客单价乘 2.9% 再加 US$0.30。",
      credit: "kaboompics / Pexels",
      sourcePage:
        "https://www.pexels.com/photo/person-holding-a-black-device-with-keypad-5239877/",
      width: 867,
      height: 1300,
    },
  ],
  "/pricing/": [
    {
      src: "/images/pricing-quote-print.jpg",
      alt: "米色桌面上一叠打印好的表格与纸质单据",
      caption:
        "订阅费和建站费是两笔账：这一页写的是本站收的订阅费，建站费在上面的测算器里算。",
      credit: "cottonbro studio / Pexels",
      sourcePage: "https://www.pexels.com/photo/close-up-photo-of-file-of-papers-8382613/",
      width: 1880,
      height: 1253,
    },
  ],
};

export function PageMedia({ route }: { route: string }) {
  const shots = SHOTS[route] || [];
  if (!shots.length) return null;
  return (
    <section className="pm-band" aria-label="页面配图">
      <div className="bd-container">
        <ul className="pm-grid">
          {shots.map((shot) => (
            <li key={shot.src}>
              <figure className="pm-fig">
                <img
                  src={shot.src}
                  alt={shot.alt}
                  width={shot.width}
                  height={shot.height}
                  loading="lazy"
                  decoding="async"
                  style={
                    {
                      "--pm-ratio": `${shot.width} / ${shot.height}`,
                    } as CSSProperties
                  }
                />
                <figcaption>
                  {shot.caption}{" "}
                  <a href={shot.sourcePage} rel="nofollow noopener" target="_blank">
                    照片：{shot.credit}
                  </a>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
