import type { PageContent } from '../../content/pages'

export const zhHome: PageContent = {
  path: '/zh/',
  title: 'CBZ Reader - 在浏览器里读 CBZ、转 PDF',
  description:
    '在浏览器中阅读 CBZ 漫画，或把 CBZ 转成 PDF，免费、无需安装。文件始终留在本机：不上传、不注册。支持日漫右开、双页、缩放、阅读进度，离线也能用。',
  h1: '在浏览器里读 CBZ 漫画',
  eyebrow: 'CBZ 阅读器与转换工具',
  lead: '打开 CBZ 直接读，或转成 PDF。两件事都在你的设备上完成。',
  tool: true,
  schema: 'app',
  schemaFeatures: [
    '在本地打开 CBZ 和 ZIP 漫画压缩包',
    '在浏览器里把 CBZ 转成 PDF，不上传文件',
    '从右到左的日漫阅读模式',
    '单页与双页排版',
    '缩放与拖动',
    '在本机保存阅读进度',
    '压缩包里套着的 CBZ 自动解开一层并逐本转换',
  ],
  updated: '2026-11-12',
  trust: [
    '文件不会上传，始终留在浏览器里，也不需要账号。',
    '压缩包里套着多本 CBZ 也能直接转',
  ],
  sections: [],
  faq: [
    {
      question: '漫画会被上传到服务器吗？',
      answer:
        '不会。文件通过浏览器的文件选择器打开，并在页面里解析，页面图片也在本地解码。文件不会发到这个网站，也不会发给第三方。',
    },
    {
      question: '第一次访问之后，离线还能用吗？',
      answer:
        '可以。页面外壳由 Service Worker 缓存，所以断网后也能重新打开阅读器；CBZ 从你的设备读取，翻页不需要网络。没有在这个站点打开过的页面不会被保存，浏览器也可能在长期不访问后清掉缓存，联网访问一次即可恢复。',
    },
    {
      question: '支持哪些格式？',
      answer:
        '支持包含 JPG、PNG、WebP、GIF、AVIF 或 BMP 页面的 CBZ 和 ZIP 压缩包。CBR 和 CB7 已在计划中，但当前版本还不支持。',
    },
    {
      question: '压缩包里又套着压缩包（包中包）能转吗？',
      answer:
        '能，只解一层：外层压缩包会被解开一次，里面的每个 CBZ 或 ZIP 各转成一份 PDF；再往里套第二层就会停下并明确说明，不会静默处理。',
    },
  ],
  tools: [
    {
      href: '/what-is-a-cbz-file/',
      label: 'CBZ 是什么文件？',
      note: 'ZIP 容器、页面和元数据。',
      kind: 'guide',
    },
    {
      href: '/how-to-open-cbz/',
      label: '如何打开 CBZ',
      note: '电脑、Android、iPhone。',
      kind: 'guide',
    },
    {
      href: '/how-to-make-a-cbz-file/',
      label: '制作 CBZ',
      note: '把扫描图打包成可读的压缩包。',
      kind: 'guide',
    },
    {
      href: '/cbz-file-wont-open/',
      label: 'CBZ 打不开怎么办',
      note: '扩展名被改过的 RAR，或加密文件。',
      kind: 'guide',
    },
    {
      href: '/cbz-vs-cbr/',
      label: 'CBZ、CBR 与 CB7',
      note: '浏览器能打开哪些容器。',
      kind: 'guide',
    },
    {
      href: '/zh/private-process/',
      label: '本地处理',
      note: '标签页究竟对文件做了什么。',
      kind: 'guide',
    },
  ],
  related: [],
}

export const zhCbzToPdf: PageContent = {
  path: '/zh/cbz-to-pdf/',
  title: 'CBZ 转 PDF - 不上传，在浏览器里完成',
  description:
    '在浏览器里把一本或多本 CBZ 漫画转成 PDF，文件不上传、无需账号。压缩包里套着的 CBZ 会自动解开一层逐本转换，JPEG 页面原样嵌入，可选原始尺寸或适配 A4。',
  h1: '不上传，把 CBZ 转成 PDF',
  eyebrow: 'CBZ 转 PDF，支持包中包',
  lead: '选一个或几个 .cbz 文件，逐本拿到 PDF，不用往返服务器。压缩包在这个标签页里解压，PDF 也在这里生成，页面从不离开你的设备。',
  converter: true,
  schema: 'app',
  schemaFeatures: [
    '在浏览器里把 CBZ 压缩包转成 PDF',
    'JPEG 页面不重新编码，原样嵌入',
    '可选原始尺寸或 A4 页面',
    '一次最多转换 20 本 CBZ',
    '能打开装有多本 CBZ 的合集',
    '不上传，也不需要账号',
    '可取消的转换，错误信息具体',
  ],
  updated: '2026-11-12',
  trust: ['不上传', 'JPEG 原样复制', '原始尺寸或 A4', '离线可用'],
  sections: [
    {
      heading: '为什么大多数 CBZ 转 PDF 工具要上传文件',
      paragraphs: [
        '别家之所以要上传，是因为活要在服务器上干：服务器要花钱养、要保持在线，转换期间还得找个地方把压缩包放住。',
      ],
      link: { href: '/zh/private-process/', label: '中间多一台服务器，对你的文件意味着什么 →' },
    },
    {
      heading: '这个标签页里是怎么转换的',
      paragraphs: [
        '浏览器既能读 ZIP 的中央目录，也能写出二进制数据，所以整件事可以留在本地。转换器用和阅读器同一套 ZIP 读取逻辑，按「先目录、再文件名」的自然排序（2.jpg 排在 10.jpg 之前），并忽略目录条目、__MACOSX 和 ComicInfo.xml。',
        '每一页 JPEG 都以 DCT 流直接写进 PDF：压缩数据原样搬过去，不解码也不重新编码。唯一的例外是带 EXIF 方向标记的 JPEG：会解码一次，让页面摆正而不是横着。PNG 页同样无损嵌入，包括透明通道。PDF 没有 WebP、GIF、AVIF、BMP 的原生格式，这几类页面会被解码一次、以质量 92 写成 JPEG。这两类页面是仅有的重新压缩路径。',
        '页面一页一页处理，中间让出线程，所以进度条会更新、标签页保持响应，取消也会在每一页开始前被检查。',
      ],
      bullets: [
        '没有方向标记的 JPEG 和 PNG 页面：不重新编码，直接嵌入。',
        'WebP、GIF、AVIF、BMP 页面，以及带 EXIF 方向标记的 JPEG：重新编码一次，质量 92 的 JPEG。',
        '页序与阅读器一致：先目录、再文件名，做自然排序。',
      ],
      figure: {
        src: '/figures/cbz-to-pdf-flow.svg',
        alt: 'CBZ 压缩包在浏览器标签页里被打开并写出 PDF，全程没有上传',
        caption: '压缩包没有离开这个页面：它在这个标签页里被解开、解码，并写出 PDF。',
        width: 720,
        height: 300,
      },
    },
    {
      heading: '包中包（嵌套压缩包）：压缩包里套着多本 CBZ 时',
      paragraphs: [
        '合集很常见：一套漫画压成一个压缩包，里面一本一个 CBZ。转换器会把外层压缩包解开一层，把里面的每个 CBZ 或 ZIP 列成一本独立漫画，逐本转换。',
        '不会合并。每本各自生成一份 PDF，最后打包成一个 ZIP 一起下载。只解一层：如果里面那本本身还是个压缩包，会明确报错说明这一点；内层是 RAR 或 7z 也会明确指出来，因为浏览器打不开这两种格式。',
      ],
      bullets: [
        '一次最多 20 本，超出的部分会提示已跳过，不会悄悄丢掉。',
        '每本各自保留页码，某一本失败不会让另一本的页码错位。',
      ],
    },
    {
      heading: '离线可用',
      paragraphs: [
        '转换器加载一次之后，就和阅读器跑在同一个离线外壳里，之后的转换完全不需要网络。你可以自己在设备上验证，方法写在本地处理那一页。',
      ],
      link: { href: '/zh/private-process/', label: '花一分钟自己验证 →' },
    },
    {
      heading: '原始尺寸还是 A4',
      paragraphs: [
        '选原始尺寸时，一个图像像素对应一个 PDF 点，所以 3000 × 4500 的扫描件会生成 3000 × 4500 点的页面。不做任何缩放，阅读器或打印机按各自的输出尺寸缩小它。大多数漫画 PDF 是这么做出来的，它保留了每一个像素。',
        '选 A4 时，每一页都变成 595 × 842 点，图片等比缩放、居中留白，不裁切也不拉伸。要打印、或者要给对超大页面处理不好的应用看，就选这个。两种模式嵌入的图像数据完全相同，文件大小几乎不变，变的只是页面几何。',
      ],
    },
    {
      heading: '转换失败的时候',
      paragraphs: [
        '每一类失败都会说清楚工具做了什么、发现了什么、你下一步怎么办，不会只给你一句“转换失败”。',
        '文件层面：文件头不是 ZIP 就直接停下，并提示检查下载是否完整；如果它其实是 RAR 或 7z 改的扩展名，会说明改名没有用，需要先解压再另存为 CBZ；加密的压缩包在开始前就被拒绝，提示先去压缩工具里去掉密码。',
        '合集（包中包）：内层是 RAR 或 7z 时，浏览器打不开，会指出是哪一类文件，让你先解压并另存为 CBZ 或 ZIP；内层那本本身还是压缩包时，只解一层就停下，提示你把里面的 CBZ 取出来重新拖进来；内层的 CBZ 全部打不开时，会说明它们可能已损坏或加密，建议逐个打开找出坏的那一本。',
        '页面层面：压缩包里没有可用图片分三种原因——里面是 TIF、PSD 这类浏览器不能解码的格式；全是空文件、macOS 的 ._ 附属文件或系统文件；确实没有任何图片条目。每种都给出对应的处理办法。',
        '内存不足：单页解包后体积过大、解包、解码、编码、写 PDF 任一步都可能触发，提示会说明卡在哪一步，办法是关掉其他标签页或把压缩包拆小。',
      ],
      bullets: [
        '个别页解码失败会被跳过，PDF 照样生成，完成后弹框告诉你跳过了几页；只有整本每一页都失败才停下报错，那多半是文件已损坏，换一份副本再试。',
        '批量里某一本失败不影响其它本：成功的照常下载，失败的在结果里单独列出原因。',
        '取消在页面之间生效，并丢弃不完整的 PDF：不会下载任何东西，也不会留下临时文件。',
      ],
    },
  ],
  faq: [
    {
      question: '转成 PDF 会损失画质吗？',
      answer:
        '没有方向标记的 JPEG 和 PNG 页面不会：压缩数据被原样复制进 PDF；只有 WebP、GIF、AVIF、BMP 页面，以及带 EXIF 方向标记的 JPEG，需要解码一次，以质量 92 写成 JPEG。',
    },
    {
      question: '能一次转换多个 CBZ 吗？',
      answer:
        '可以，一次最多 20 个文件或合计 2 GB，逐本转换。每本都会生成独立的 PDF，页序不会串到别本；两本及以上会打包成一个 ZIP（comics-pdf.zip），不同漫画的页面不会合并成一份文档。批量里某个文件失败时，其余文件照常下载，失败的文件名会列在弹框里。',
    },
    {
      question: '我的包里装的是多本 CBZ（包中包），能转吗？',
      answer:
        '能。这种合集会被自动解开一层：里面的每个 CBZ 或 ZIP 都作为一本单独列出、单独转换，最后打包成一个 ZIP；页面不会合并成一份文档。只解开一层，内层是 RAR 或 7z 时仍然会被拒绝，因为浏览器打不开它们。',
    },
    {
      question: '带密码的压缩包会怎样？',
      answer: '会被拒绝并给出说明。先用解压工具去掉密码、另存为普通 CBZ，再来转换那个文件。',
    },
    {
      question: '页面尺寸该选哪个？',
      answer:
        '要和扫描件完全一致的存档 PDF 选原始尺寸；要打印选 A4。两种模式的图像数据相同，所以画质和文件大小几乎没差别。',
    },
    {
      question: '能转换我买来的漫画而不上传吗？',
      answer:
        '可以。整个流程没有上传这一步：压缩包从你的磁盘打开，PDF 在同一个标签页里写出。',
    },
    {
      question: '能转多大的 CBZ？',
      answer:
        '没有额度限制，因为不往服务器发送任何东西；上限是标签页拿到的内存。几百页普通扫描件在电脑上转起来很轻松，几百页超大扫描件在手机上可能耗尽内存。转换会在页面之间停顿，取消会停下并丢弃不完整的 PDF。',
    },
  ],
  related: ['/', '/what-is-a-cbz-file/', '/cbz-file-wont-open/'],
  bridge: {
    text: '只是想翻一遍这个压缩包，不需要转换？',
    href: '/zh/',
    label: '在浏览器阅读器里打开这本 CBZ',
  },
}

export const zhPrivateProcess: PageContent = {
  path: '/zh/private-process/',
  title: '本地处理 - 标签页里究竟发生了什么',
  description:
    'CBZ 的本地处理：压缩包在这个标签页里解开，页面在这里解码，PDF 也在这里写出，全程没有网络请求。这里说明它排除了什么、没排除什么，以及怎么用一分钟自己验证。',
  h1: '是本地处理，不是一个在线服务',
  eyebrow: '打开盖子看看',
  lead: '下面这些事都发生在这个标签页里，没有另一头可以接收文件。',
  schema: 'article',
  updated: '2026-11-13',
  sections: [
    {
      heading: '「本地处理」在这里指什么',
      paragraphs: [
        '晚上十一点，同事发来一个 .cbz。公司电脑装着一套锁死的系统，没有漫画软件，也不允许自己装。你于是打开一个浏览器标签页来读它。',
        '整件事就这么简单：文件进来，处理在标签页里完成，结果回到你手上。这个循环里没有任何一处可以顺手把副本发出去。',
      ],
    },
    {
      heading: '别家为什么非上传不可',
      paragraphs: [
        '上传型网站正好相反：你的压缩包离开标签页，去一台装了相应软件、内存也够用的机器上，最后回来一个链接。你面前的页面只负责把文件送出去。',
        '副本留在别人控制的机器上，删不删、什么时候删由对方决定——常常更久，缓存或日志里还会再留一份。服务器容量是要花钱的，所以文件一大，通常就要求有账号或付费档位。而且服务明天必须还在，这个工具才算能用。这不是谁存心使坏，是中间放一台服务器必然的结果。',
      ],
    },
    {
      heading: '那几句承诺，各自靠什么撑着',
      paragraphs: [
        '你在酒店的 Wi-Fi 上，用的是公司电脑，规定不许上传任何文件。首页写了四句承诺，每一句背后都有一件具体的事。',
      ],
      table: {
        head: ['承诺', '靠什么成立'],
        rows: [
          ['文件留在你的设备上', '浏览器把文件交给页面，页面没有可以把它交出去的上传地址'],
          ['读', '就在它原本所在的位置打开，不先复制到某个服务上'],
          ['转', '解码和拼装都在你的机器上，不在我们这边'],
          ['不交出去', '保存的是你的浏览器：没有链接要收，也没有副本落在谁手里'],
        ],
      },
      link: { href: '/zh/cbz-to-pdf/', label: '转换一步步是怎么跑的 →' },
    },
    {
      heading: '一个文件走过的路',
      flow: ['解包', '解码', '排版', '交付'],
      paragraphs: [
        '手机上一个 App 都没装，也能打开一个 400 MB 的压缩包。',
        '解包、解码、排版都在标签页里跑；交付有两条出口，像素送到屏幕，PDF 字节送到下载。两条出口都不通往服务器。',
      ],
    },
    {
      heading: '标签页的边界在哪（隐私细节）',
      paragraphs: [
        '这个站仍然有服务器和账单，所以有三件小事发生在标签页之外。它们都不包含你的文件。',
      ],
      bullets: [
        'Cloudflare（CDN）：能看到请求的基本信息，比如 IP 地址和浏览器类型（但从不涉及你的文件）。',
        'Umami（统计）：每次访问或转换收到一条事件，但不涉及任何文件数据。',
        '浏览器存储：把语言选择和阅读进度存在本地，清除站点数据就都没了。',
      ],
    },
    {
      heading: '一分钟自己验证',
      paragraphs: ['挑一个真实文件，处理的时候盯着浏览器看。'],
      bullets: [
        '打开 DevTools → Network，按本站域名过滤，再开始处理。页面和脚本会加载，统计上报会有一条，但没有任何请求携带压缩包或页面图片。',
        '在手机上先联网打开这一页，切到飞行模式后刷新，再转换一个本地 CBZ。PDF 依然能生成并保存。',
        '在请求列表里找找有没有接收文件的接口。找不到。',
      ],
    },
  ],
  faq: [
    {
      question: '本地处理具体是怎么跑的？',
      answer:
        '浏览器在标签页里读 ZIP 中央目录，一次取一页，再由 pdf-lib 在本地写出 PDF 字节。结果以标签页里生成的 Blob 下载交给你，所以没有任何请求携带压缩包，服务器上也没有副本会过期或被删除。',
    },
    {
      question: '这和隐私页是一回事吗？',
      answer: '隐私页列的是收集了哪些信息、为什么收集。这页讲的是代码拿文件做了什么。',
    },
    {
      question: '浏览器存储里到底存了什么？',
      answer: '语言偏好和阅读进度，还有 Service Worker 存下的这一页。清除站点数据就全清了。',
    },
    {
      question: '为什么在飞机上也能转换完？',
      answer: '第一次访问后 Service Worker 把页面和脚本留在了本机。压缩包本来就在你的磁盘上。',
    },
    {
      question: '换个浏览器会怎样？',
      answer: '什么都带不过去。阅读进度留在写它的那个浏览器里。',
    },
  ],
  related: [
    { href: '/zh/', label: '回到阅读器' },
    { href: '/zh/cbz-to-pdf/', label: '拿一个文件试试' },
    { href: '/privacy/', label: '这个站收集什么' },
    { href: '/cbz-vs-cbr/', label: '换个容器会有什么不同' },
  ],
}

export default {
  nav: {
    primary: '主导航',
    reader: '阅读器',
    cbzToPdf: 'CBZ 转 PDF',
    privateProcess: '本地处理',
    // Footer labels only; the top bar is the three entries above.
    howToOpen: '如何打开 CBZ',
    compare: 'CBZ 与 CBR',
  },
  header: {
    language: '语言',
    noTranslation: '这一页还没有{lang}版本。',
    localeName: { en: '英文', zh: '中文', ja: '日文' },
    themeDark: '切换到深色主题',
    themeLight: '切换到浅色主题',
  },
  footer: {
    tagline: '文件只留在你的设备上。',
    label: '页脚导航',
    about: '关于',
    privacy: '隐私政策',
    terms: '使用条款',
    disclaimer: '免责声明',
    github: 'GitHub 仓库',
  },
  breadcrumb: {
    label: '面包屑导航',
    reader: '阅读器',
  },
  convert: {
    kicker: 'CBZ → PDF',
    title: '把 CBZ 转成 PDF',
    lead: '把一个或多个 .cbz 文件拖到这里，或从设备中选择。每个压缩包都在这个标签页里解压，逐本转换。',
    choose: '选择 CBZ 文件',
    chooseAria: '选择要转换的一个或多个 CBZ 文件',
    fine: '不会上传。JPEG 页面不重新编码，直接嵌入。',
    ready: '可以开始转换',
    pageSize: '页面尺寸',
    sizeOriginal: '原始尺寸',
    sizeOriginalNote: '每一页与图像像素完全对应，不做缩放。',
    sizeA4: '适配 A4',
    sizeA4Note: '等比缩放到 A4 并留白，不裁切，适合打印。',
    start: '转换为 PDF',
    startAnother: '换一个文件',
    fineDownload: 'PDF 一准备好就会自动下载。',
    working: '正在转换',
    building: '正在生成 PDF…',
    reading: '正在读取压缩包',
    unpacking: '正在展开合集…',
    expandedNote: '这个文件里装的是多本漫画，已按每本分别列出。',
    expandedSkipped:
      '包里有 {count} 个压缩包没有处理：RAR 和 7z 浏览器打不开，加密文件读不了，而且最多只取前 20 本。',
    progress: '第 {done} 页 / 共 {total} 页',
    cancel: '取消',
    done: '完成',
    readyTitle: 'PDF 已就绪',
    pagesOne: '{count} 页',
    pagesMany: '{count} 页',
    a4Note: 'A4',
    originalNote: '原始页面尺寸',
    download: '下载 {name}',
    convertAnother: '转换另一个文件',
    startMany: '转换 {count} 个文件',
    addMore: '继续添加文件',
    clear: '清空列表',
    selectedMany: '{count} 个文件 · {size}',
    removeFile: '移除 {name}',
    bookProgress: '第 {done} 本 / 共 {total} 本',
    limitFiles: '一次最多 {max} 个文件，多出的部分会被略过。',
    limitBytes: '这些文件合计超过 {size}。请分成两批转换。',
    batchTitle: 'PDF 已全部就绪',
    booksOne: '{count} 份 PDF',
    booksMany: '{count} 份 PDF',
    showFailed: '哪些文件失败了？',
    partialTitle: '有文件未能转换',
    partialLead:
      '{total} 个文件中有 {failed} 个失败。转换成功的已可以下载，下面的列表会说明每个文件失败的原因。',
    allFailed: '{count} 个文件全部转换失败。',
    fineDone: '文件从未离开你的设备。',
    noscript:
      '解压压缩包和生成 PDF 需要 JavaScript。所有处理都在浏览器里完成，文件不会发送到服务器。',
    failed: '转换失败',
    failedTitle: '这个文件无法转换成 PDF',
    tryAnother: '换一个文件试试',
    skippedTitle: '有页面被跳过',
    skippedOne: '有 1 页无法解码，已从 PDF 中略过，其余页面正常转换。',
    skippedMany: '有 {count} 页无法解码，已从 PDF 中略过，其余页面正常转换。',
    close: '关闭',
    errNotZip:
      '这个文件不是 ZIP 压缩包，里面没有可解开的页面。CBZ 其实就是装着图片页的 ZIP，先确认文件是否下载完整。',
    errNotZipRar:
      '这是 RAR（CBR）压缩包。浏览器没有 RAR 解码器，改成 .cbz 后缀也没用：在电脑上解出页面、重新存成 CBZ，再来转换。',
    errNotZip7z:
      '这是 7z（CB7）压缩包。浏览器没有 7z 解码器：在电脑上解出页面、重新存成 CBZ，再来转换。',
    errEncrypted:
      '这个压缩包有密码保护。先用压缩工具去掉密码、存成普通 CBZ，再回来转换；浏览器读不了加密页面。',
    errNoImages:
      '压缩包能打开，但里面 {entries} 个条目没有一个是页面图片（JPG、PNG、WebP、GIF、AVIF 或 BMP）。',
    errNoImagesFormat:
      '包里的页面是 {ext} 文件，浏览器无法解码这种格式。先转成 JPG 或 PNG 重新打包，再回来转换。',
    errNoImagesNested:
      '这个包里装的是 {ext} 文件，不是页面图片。合集里的 CBZ 或 ZIP 会自动拆开逐本转换，但 RAR 和 7z 浏览器打不开：先把它们解出来存成 CBZ 或 ZIP。',
    errNoImagesNestedDeep:
      '外层合集已经自动解开一层，剩下的「{name}」本身又是一个合集；目前只解开一层，所以它仍然没有页面图片。把「{name}」里的 CBZ 或 ZIP 单独拿出来拖进来即可。',
    errNoImagesNestedUnreadable:
      '这个包里装的是 CBZ 或 ZIP 文件，但一个都打不开。它们可能已损坏或加密：逐个单独打开，找出坏掉的那个。',
    errNoImagesFiltered:
      '包内图片全被跳过了：要么是空文件，要么是 macOS 附属文件或系统文件。用压缩工具只把页面重新打包后再试。',
    errUnreadable:
      '全部 {pages} 页都无法解码，没有可嵌入的图片数据。文件可能已损坏，换一个副本再试。',
    errMemorySize:
      '有一页解开后需要 {size} MB，超出标签页能承载的大小。把这一页拆出去，或用桌面工具转换。',
    errMemoryRead: '浏览器在解压某一页时内存不足。关掉其他标签页，或把压缩包拆小一点再转。',
    errMemoryDecode: '浏览器在解码某一页时内存不足。关掉其他标签页，或把压缩包拆小一点再转。',
    errMemoryEncode: '浏览器在重新编码某一页时内存不足。关掉其他标签页，或把压缩包拆小一点再转。',
    errMemoryDocument: '浏览器在生成 PDF 时内存不足。关掉其他标签页再试一次。',
    errMemoryWrite: '浏览器在写入 PDF 文件时内存不足。关掉其他标签页，或把压缩包拆小。',
    errMemory: '浏览器内存不足。关掉其他标签页，或换成更小的压缩包。',
    errUnknown:
      '转换在浏览器里中断，PDF 没有写出来，也没有下载任何文件。再试一次；如果仍然失败，这个压缩包可能超出了浏览器能处理的范围。',
  },
  home: {
    readInBrowser: '在浏览器里阅读',
    readNote: '打开压缩包就能翻页，文件不会上传。',
    pickFile: '选择文件',
    convertTitle: '转成 PDF',
    convertNote: '按原始尺寸或 A4 重新生成 PDF，内容仍在本机处理。',
    openConverter: '打开转换工具',
    sampleTitle: '用样例漫画试一下',
    sampleNote: '直接打开一部公版短篇，不需要准备文件。',
    recentTitle: '最近打开',
    clearAll: '全部清除',
    readerLabel: 'CBZ 阅读器',
    openTitle: '打开 CBZ 文件',
    openLead: '把 .cbz 文件拖到这里，或从设备中选择。压缩包只在本地读取。',
    choose: '选择 CBZ 文件',
    fine: '不会上传。支持 CBZ 和 ZIP 压缩包。',
    tip: '小提示：在 iPhone 或 iPad 上，先打开本页，再从「文件」App 里选择文件。iOS 不允许网站注册为文件处理器。',
    noscript:
      '解压和显示 CBZ 页面需要 JavaScript。所有解析都在浏览器里完成，不会发送到服务器。',
    toolsHeading: '处理 CBZ 文件',
    kindSample: '样例',
    kindTool: '工具',
    kindGuide: '指南',
    questions: '常见问题',
    ctaTitle: '现在就打开一本 CBZ',
    ctaLead: '把文件拖进阅读器，它不会离开你的设备。',
    ctaButton: '打开 CBZ 阅读器',
    related: '继续阅读',
    defaultTrust: ['不上传', '无需账号', '支持右开', '记住进度'],
  },
  shelf: {
    modeSingle: '单页',
    modeDouble: '双页',
    modeScroll: '连续',
    justNow: '刚刚',
    minutesAgo: '{count} 分钟前',
    hoursAgo: '{count} 小时前',
    daysAgo: '{count} 天前',
    meta: '{pages} 页 · {mode} · 第 {page} 页',
    wrongFile: '刚才选的是「{picked}」。要回到第 {page} 页，请重新选择「{expected}」。',
    tooLarge: '这个文件太大，无法保留副本（或副本已被清理）。重新选择「{name}」后会从第 {page} 页继续。',
    remove: '从最近打开中移除 {name}',
    clearConfirm: '要移除所有最近文件、本地副本和书签吗？',
  },
  reader: {
    kicker: 'CBZ / ZIP',
    readingArchive: '正在读取压缩包…',
    openTitle: '打开 CBZ 文件',
    buildingList: '正在整理页序并解码第一页。',
    openLead: '把 .cbz 文件拖到这里，或从设备中选择。页面只在本地解压。',
    opening: '正在打开…',
    chooseFile: '选择 CBZ 文件',
    fine: '不会上传。支持 CBZ 和 ZIP 压缩包。',
    modeSingle: '单页',
    modeDouble: '双页',
    modeScroll: '连续',
    modeTitle: '阅读模式：{mode}，点击切换',
    modeAria: '当前阅读模式：{mode}。切换到下一模式。',
    zoomTitle: '缩放 {level}%，点击适应宽度',
    zoomAria: '当前缩放 {level}%，重置为适应宽度',
    bookmarkAdd: '给本页加书签',
    bookmarkRemove: '移除本页书签',
    rtlTitle: '阅读方向：从右到左，点击改为从左到右',
    ltrTitle: '阅读方向：从左到右，点击改为从右到左',
    rtlAria: '当前从右到左阅读。改为从左到右。',
    ltrAria: '当前从左到右阅读。改为从右到左。',
    openAnother: '打开另一个 CBZ 文件',
    moreOptions: '更多选项',
    moreOptionsAria: '更多阅读选项',
    optionsLabel: '阅读选项',
    rtlOption: '从右到左阅读',
    on: '开',
    off: '关',
    showBrowser: '显示浏览器界面（F）',
    hideBrowser: '隐藏浏览器界面（F）',
    bookmarkRemoveShort: '移除书签',
    theme: '主题',
    darkMode: '深色模式',
    bookmarks: '书签',
    pageNumber: '第 {page} 页',
    here: '当前',
    removeBookmarkPage: '移除第 {page} 页的书签',
    comicInfo: '漫画信息',
    close: '关闭阅读器',
    iosHint: '添加到主屏幕后，阅读时可以隐藏 Safari 的工具栏。',
    dismiss: '知道了',
    dismissHint: '关闭提示',
    comicPages: '漫画页面',
    retry: '重试',
    dropToOpen: '松开以打开',
    resumed: '已从第 {page} 页继续',
    startOver: '从头开始',
    prev: '上一页',
    next: '下一页',
    page: '页码',
    thumbnails: '页面缩略图',
    pages: '页面',
    pageCount: '{count} 页',
    contents: '目录',
    goToPage: '跳到第 {page} 页',
    singlePage: '第 {page} 页 / 共 {total} 页',
    doublePage: '第 {page} 页 / 共 {total} 页',
    doublePages: '第 {start}-{end} 页 / 共 {total} 页',
    genericError: '打开这个文件时出了点问题。',
  },
  errors: {
    unsupportedCbr:
      '暂不支持 CBR（RAR）压缩包。请先转成 CBZ：解压出页面图片，再重新打包为 .cbz 文件。只把 .cbr 改名成 .cbz 不够，里面的容器仍然是 RAR。',
    unsupportedCb7:
      '暂不支持 CB7（7z）压缩包。请先转成 CBZ：解压出页面图片，重新打包为 .cbz 文件，再打开新的压缩包。',
    notZip:
      '这个文件无法按 CBZ 或 ZIP 压缩包读取。如果它来自 CBR（RAR）或 CB7（7z），请先转成 CBZ 再试。',
    encrypted: '这个压缩包有密码保护。请先去掉密码再打开。',
    noImages: '这个压缩包里没有可读取的图片。',
    missingPage: '这个压缩包里没有这一页。',
    decode: '这一页无法解码。',
    topLevel: '最上层',
  },
}
