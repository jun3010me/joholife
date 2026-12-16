// ネットワーク構築シミュレータ：シナリオのデータ
// シナリオを追加するときは、このファイルの NET_SCENARIOS に足すだけでよい。
//
// 手順は上から順番に進み、一度クリアした手順は戻らない（途中でつなぎ方を変えるシナリオがあるため）。
//   check(net)      … 今の構成がその手順を満たしているか。net は「💾 保存」のJSONと同じ形
//   ping(net, p)    … Pingを送る手順。p は { ok, from, to }（from・to は net の機器）。通った・失敗したを見て返す
//   http(net, p)    … HTTP通信を送る手順。p は ping と同じ形に、host（名前で送ったときの、その名前）を足したもの
//   retry           … Ping・HTTPの手順で、求めているのとちがう結果だったときに出す助言
//   advise(net)     … check の手順で、まだできていないときに出す助言（なければ null）。計算する課題で、どこがちがうかを伝える
(function () {
    // ---------- 判定用のヘルパー ----------
    const ofType = (net, type) => net.devices.filter(d => d.type === type);
    const ip = (d) => d.config.ipAddress;
    const byIP = (net, type, addr) => ofType(net, type).find(d => ip(d) === addr && d.config.subnetMask === '255.255.255.0') || null;
    const linked = (net, a, b) => net.connections.some(c =>
        (c.from.deviceId === a.id && c.to.deviceId === b.id) || (c.from.deviceId === b.id && c.to.deviceId === a.id));
    // 機器が全部つながっているスイッチ
    const commonSwitch = (net, devices) =>
        devices.every(Boolean) && (ofType(net, 'switch').find(s => devices.every(d => linked(net, s, d))) || null);
    const directPCs = (net) => {
        const pcs = ofType(net, 'pc');
        return pcs.some((a, i) => pcs.slice(i + 1).some(b => linked(net, a, b)));
    };
    const between = (p, a, b) => (ip(p.from) === a && ip(p.to) === b) || (ip(p.from) === b && ip(p.to) === a);
    const byName = (net, name) => net.devices.find(d => d.name === name);
    const firstOf = (net, type) => ofType(net, type)[0];
    // 機器aの端子portと、機器bの端子がつながっているか（端子を問わないときは null）。つながっていれば、bの端子のIDを返す
    const wired = (net, a, portA, b, portB) => {
        if (!a || !b) return null;
        for (const c of net.connections) {
            for (const [x, y] of [[c.from, c.to], [c.to, c.from]]) {
                if (x.deviceId === a.id && y.deviceId === b.id && (!portA || x.portId === portA) && (!portB || y.portId === portB)) return y.portId;
            }
        }
        return null;
    };
    // DHCPで、prefix（例 192.168.1.）のIPアドレスを受け取っているか
    const gotIP = (d, prefix) => !!d && d.config.dhcpEnabled === true && String(ip(d) || '').startsWith(prefix);
    const lanDhcp = (router, lan) => !!router && !!router.config[lan] && router.config[lan].dhcpEnabled === true;
    const toNum = (s) => {
        const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s || '').trim());
        if (!m || m.slice(1).some(x => Number(x) > 255)) return null;
        return m.slice(1).reduce((n, x) => n * 256 + Number(x), 0);
    };
    // 2台が同じネットワークの、別々のホストアドレスになっているか
    const sameNetwork = (a, b) => {
        const x = toNum(ip(a)), y = toNum(ip(b)), mask = toNum(a.config.subnetMask);
        if (x === null || y === null || !mask || mask !== toNum(b.config.subnetMask) || x === y) return false;
        const size = 2 ** 32 - mask;
        const host = (n) => n % size !== 0 && n % size !== size - 1;
        return Math.floor(x / size) === Math.floor(y / size) && host(x) && host(y);
    };
    const named = (p, a, b) => (p.from.name === a && p.to.name === b) || (p.from.name === b && p.to.name === a);

    // ---------- シナリオ ----------
    const pcLan = {
        id: 'pc-lan',
        title: '① PCをつないでPingを通す',
        desc: 'PC2台をケーブルで直接つなぎ、通信できるか確かめます。そのあとスイッチを使って、3台のLANに広げましょう。',
        quiz: { href: '/quiz/network-scenario-lan', label: 'ネットワークシナリオ課題①', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: '3台のLANができました！',
        steps: [
            {
                text: 'PCを2台置く',
                hint: '上にある「PC」を、下の広いところへドラッグします。',
                check: (net) => ofType(net, 'pc').length >= 2
            },
            {
                text: '2台のPCを、LANケーブルで直接つなぐ',
                hint: 'PCについている小さな端子から、もう1台の端子までドラッグします。',
                check: directPCs
            },
            {
                text: 'PC-1のIPアドレスを 192.168.0.2 にする',
                hint: 'PC-1を押して「設定」を開きます。「DHCPでIPアドレスを自動取得」のチェックを外してから入力します。サブネットマスクは 255.255.255.0 のままです。',
                check: (net) => !!byIP(net, 'pc', '192.168.0.2')
            },
            {
                text: 'PC-2のIPアドレスを 192.168.0.3 にする',
                hint: 'PC-1と同じように設定します。192.168.0 までが同じなので、2台は同じネットワークになります。',
                check: (net) => !!byIP(net, 'pc', '192.168.0.2') && !!byIP(net, 'pc', '192.168.0.3')
            },
            {
                text: '2台の間でPingを通す',
                hint: '「Ping」を押し、送信元のPCを選んで、宛先にもう1台のIPアドレスを入れます。',
                retry: 'Pingが通りませんでした。ケーブルと、2台のIPアドレスを見直しましょう。',
                ping: (net, p) => p.ok && between(p, '192.168.0.2', '192.168.0.3')
            },
            {
                text: '直接つないだケーブルを外して、スイッチを1台置く',
                hint: 'もう一度「Ping」を押してPingを終えます。ケーブルをダブルクリック（タブレットは続けて2回タップ）すると外れます。',
                check: (net) => !directPCs(net) && ofType(net, 'switch').length >= 1
            },
            {
                text: '2台のPCを、スイッチにつなぐ',
                hint: '3台以上をつなぐときは、スイッチを使います。スイッチの端子は、どれを使ってもかまいません。',
                check: (net) => !!commonSwitch(net, [byIP(net, 'pc', '192.168.0.2'), byIP(net, 'pc', '192.168.0.3')])
            },
            {
                text: '3台目のPCを置いてスイッチにつなぎ、IPアドレスを 192.168.0.4 にする',
                hint: 'IPアドレスは、同じネットワークの中で重ならないようにします。',
                check: (net) => !!commonSwitch(net, ['192.168.0.2', '192.168.0.3', '192.168.0.4'].map(a => byIP(net, 'pc', a)))
            },
            {
                text: '3台目のPCから、ほかのPCへPingを通す',
                hint: 'パケットがスイッチを通っていくようすを見てみましょう。',
                retry: 'Pingが通りませんでした。3台目のPCの設定と、スイッチへのケーブルを見直しましょう。',
                ping: (net, p) => p.ok && (between(p, '192.168.0.4', '192.168.0.2') || between(p, '192.168.0.4', '192.168.0.3'))
            }
        ]
    };

    const trouble = {
        id: 'trouble',
        title: '② つながらない原因を探す',
        desc: '3台のPCがスイッチにつながっていますが、通信できないPCがあります。Pingを使って原因を見つけ、直しましょう。',
        json: '/network-simulator/exercises/network-troubleshooting-problem.json',
        quiz: { href: '/quiz/network-scenario-trouble', label: 'ネットワークシナリオ課題②', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: '原因を見つけて直せました！',
        steps: [
            {
                text: 'PC-1からPC-2へ、Pingが通ることを確かめる',
                hint: 'まず、つながっているところを確かめます。「Ping」を押し、PC-1を選んで、宛先にPC-2のIPアドレス（PCの下に出ています）を入れます。',
                ping: (net, p) => p.ok && named(p, 'PC-1', 'PC-2')
            },
            {
                text: 'PC-1からPC-3へPingを送り、失敗することを確かめる',
                hint: '同じように、宛先にPC-3のIPアドレスを入れます。失敗の理由が、画面の上に出ます。',
                ping: (net, p) => !p.ok && named(p, 'PC-1', 'PC-3')
            },
            {
                text: 'PC-3の設定のまちがいを見つけて直す',
                hint: 'もう一度「Ping」を押してPingを終えます。PC-1・PC-2・PC-3の設定を開いて、見比べてみましょう。1台だけ、ちがうネットワークの番号になっていませんか。',
                check: (net) => {
                    const pc = ofType(net, 'pc');
                    const pc3 = pc.find(d => d.name === 'PC-3');
                    const m = pc3 && /^192\.168\.1\.(\d{1,3})$/.exec(ip(pc3) || '');
                    if (!m || Number(m[1]) < 1 || Number(m[1]) > 254 || pc3.config.subnetMask !== '255.255.255.0') return false;
                    return net.devices.every(d => d === pc3 || ip(d) !== ip(pc3));
                }
            },
            {
                text: 'PC-1からPC-3へ、Pingが通ることを確かめる',
                hint: '直したあとは、必ずもう一度Pingを送って確かめます。',
                retry: 'まだ通りません。PC-3の設定を、もう一度見直しましょう。',
                ping: (net, p) => p.ok && named(p, 'PC-1', 'PC-3')
            }
        ]
    };

    const twoLan = {
        id: 'two-lan',
        title: '③ ルーターで2つのLANをつなぐ',
        desc: 'PC2台ずつのLANを2つ作り、ルーターでつなぎます。IPアドレスは、ルーターのDHCPで自動的に配ります。',
        json: '/network-simulator/exercises/network-construction-3-problem.json',
        quiz: { href: '/quiz/network-scenario-two-lan', label: 'ネットワークシナリオ課題③', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: '2つのLANがつながりました！',
        steps: [
            {
                text: 'PC-1・PC-2をスイッチ-1に、PC-3・PC-4をスイッチ-2につなぐ',
                hint: '端子から端子までドラッグします。スイッチの端子は、どれを使ってもかまいません。',
                check: (net) => [['PC-1', 'スイッチ-1'], ['PC-2', 'スイッチ-1'], ['PC-3', 'スイッチ-2'], ['PC-4', 'スイッチ-2']]
                    .every(([a, b]) => wired(net, byName(net, a), null, byName(net, b), null))
            },
            {
                text: 'スイッチ-1をルーターのLAN1に、スイッチ-2をLAN2につなぐ',
                hint: 'ルーターには、ネットワークごとに別の端子があります。端子の名前をよく見てつなぎましょう。',
                check: (net) => !!wired(net, byName(net, 'スイッチ-1'), null, firstOf(net, 'router'), 'lan1')
                    && !!wired(net, byName(net, 'スイッチ-2'), null, firstOf(net, 'router'), 'lan2')
            },
            {
                text: 'ルーターの、LAN1とLAN2のDHCPを有効にする',
                hint: 'ルーターを押して「設定」を開きます。LAN1は 192.168.1、LAN2は 192.168.2 のネットワークです。配るIPアドレスの範囲は、そのままでかまいません。',
                check: (net) => lanDhcp(firstOf(net, 'router'), 'lan1') && lanDhcp(firstOf(net, 'router'), 'lan2')
            },
            {
                text: '4台のPCを、DHCPでIPアドレスを自動取得する設定にする',
                hint: 'PCの下に出ているIPアドレスが、どう変わるかを見てみましょう。',
                check: (net) => gotIP(byName(net, 'PC-1'), '192.168.1.') && gotIP(byName(net, 'PC-2'), '192.168.1.')
                    && gotIP(byName(net, 'PC-3'), '192.168.2.') && gotIP(byName(net, 'PC-4'), '192.168.2.')
            },
            {
                text: 'PC-1からPC-2へ、Pingを通す',
                hint: '同じLANの中の通信です。ルーターを通るかどうかに注目しましょう。',
                retry: 'Pingが通りませんでした。スイッチ-1のケーブルと、PCの設定を見直しましょう。',
                ping: (net, p) => p.ok && named(p, 'PC-1', 'PC-2')
            },
            {
                text: 'PC-1からPC-3へ、LANをまたいでPingを通す',
                hint: 'ちがうネットワークへの通信です。さっきと道すじがどうちがうか、見比べてみましょう。',
                retry: 'Pingが通りませんでした。PC-1を送信元にして、PC-3のIPアドレスを宛先にします。それでも通らないときは、ケーブルとDHCPの設定を見直しましょう。',
                ping: (net, p) => p.ok && p.from.name === 'PC-1' && p.to.name === 'PC-3'
            }
        ]
    };

    // ルーター・Webサーバーなどがつながっている、インターネットの端子（isp1〜isp6）。onu をはさんでつなぐ
    const ispOf = (net, d, port) => {
        const net0 = firstOf(net, 'internet');
        for (const onu of ofType(net, 'onu')) {
            if (!wired(net, d, port, onu, 'lan')) continue;
            const isp = wired(net, onu, 'wan', net0, null);
            if (isp) return isp;
        }
        return null;
    };
    const ispDhcp = (net, isp) => {
        const net0 = firstOf(net, 'internet');
        return !!isp && !!net0.config[isp] && net0.config[isp].dhcpEnabled === true;
    };
    const GLOBAL = '203.0.113.';
    const routerGlobal = (r) => !!r && !!r.wanConfig && r.wanConfig.dhcpEnabled === true && String(r.wanConfig.ipAddress || '').startsWith(GLOBAL);

    const webServer = {
        id: 'web-server',
        title: '④ インターネットのWebサーバーにアクセスする',
        desc: '家のLANとWebサーバーを、それぞれONUでインターネットにつなぎ、PCからWebサーバーにアクセスします。',
        json: '/network-simulator/exercises/network-construction-4-problem.json',
        quiz: { href: '/quiz/network-scenario-web-server', label: 'ネットワークシナリオ課題④', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: 'インターネットの向こうのWebサーバーにアクセスできました！',
        steps: [
            {
                text: 'PC-1・PC-2をスイッチに、スイッチをルーターのLAN1につなぐ',
                hint: 'まず、家の中のLANを作ります。',
                check: (net) => {
                    const sw = firstOf(net, 'switch');
                    return !!wired(net, byName(net, 'PC-1'), null, sw, null) && !!wired(net, byName(net, 'PC-2'), null, sw, null)
                        && !!wired(net, sw, null, firstOf(net, 'router'), 'lan1');
                }
            },
            {
                text: 'ルーターのWANからONU-1を通して、インターネットにつなぐ',
                hint: 'ルーターのWANをONU-1のLANに、ONU-1のWANをインターネットのISP1につなぎます。ONUは、光回線の信号とLANの信号を変換する機器です。',
                check: (net) => !!ispOf(net, firstOf(net, 'router'), 'wan')
            },
            {
                text: 'WebサーバーもONU-2を通して、インターネットの別のISPにつなぐ',
                hint: 'ONU-2のWANは、ISP1以外の空いている端子につなぎます。',
                check: (net) => !!ispOf(net, firstOf(net, 'router'), 'wan') && !!ispOf(net, firstOf(net, 'server'), null)
            },
            {
                text: 'インターネットの設定で、使っている2つのISPのDHCPを有効にする',
                hint: 'ISP（プロバイダ）が、グローバルIPアドレスを配れるようにします。どの番号のISPにつないだかを確かめましょう。',
                check: (net) => ispDhcp(net, ispOf(net, firstOf(net, 'router'), 'wan')) && ispDhcp(net, ispOf(net, firstOf(net, 'server'), null))
            },
            {
                text: 'ルーターのWANとWebサーバーを、DHCPでIPアドレスを自動取得する設定にする',
                hint: 'どちらも 203.0.113 で始まるグローバルIPアドレスを受け取れば成功です。',
                check: (net) => routerGlobal(firstOf(net, 'router')) && gotIP(firstOf(net, 'server'), GLOBAL)
            },
            {
                text: 'ルーターのLAN1のDHCPを有効にして、PC-1とPC-2もDHCPで自動取得する設定にする',
                hint: 'PCが受け取るのは、192.168 で始まるプライベートIPアドレスです。Webサーバーのアドレスと見比べてみましょう。',
                check: (net) => lanDhcp(firstOf(net, 'router'), 'lan1') && gotIP(byName(net, 'PC-1'), '192.168.1.') && gotIP(byName(net, 'PC-2'), '192.168.1.')
            },
            {
                text: 'PCからWebサーバーへ、Pingを通す',
                hint: '宛先は、Webサーバーの下に出ているIPアドレスです。',
                retry: 'Pingが通りませんでした。PCを送信元、WebサーバーのIPアドレスを宛先にします。それでも通らないときは、ケーブルと設定を見直しましょう。',
                ping: (net, p) => p.ok && p.from.type === 'pc' && p.to.type === 'server'
            },
            {
                text: 'PCからWebサーバーへ、HTTP通信をする',
                hint: 'もう一度「Ping」を押してPingを終えます。「HTTP」を押し、送信元のPCを選んで、宛先にWebサーバーのIPアドレスを入れます。',
                retry: 'このつなぎ方では、Webサーバーに届きません。ケーブルと設定を見直しましょう。',
                http: (net, p) => p.ok && p.from.type === 'pc' && p.to.type === 'server'
            }
        ]
    };

    const HOST = 'www.example.jp';
    const dns = {
        id: 'dns',
        title: '⑤ DNSで名前解決をする',
        desc: '④の続きです。DNSサーバーをつないで、IPアドレスの代わりに名前でWebサーバーにアクセスできるようにします。',
        json: '/network-simulator/exercises/network-scenario-dns.json',
        quiz: { href: '/quiz/network-scenario-dns', label: 'ネットワークシナリオ課題⑤', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: '名前でWebサーバーにアクセスできました！',
        steps: [
            {
                text: 'まず、PC-1からWebサーバーへ、IPアドレスを使ってHTTP通信をする',
                hint: '「HTTP」を押し、PC-1を選んで、宛先にWebサーバーのIPアドレスを入れます。いつもこの数字を覚えておくのは大変ですね。',
                retry: 'Webサーバーに届きませんでした。ケーブルや設定が変わっていないか見直しましょう。',
                http: (net, p) => p.ok && p.from.name === 'PC-1' && p.to.type === 'server'
            },
            {
                text: 'DNSサーバーをONU-3につなぎ、インターネットの空いているISPにつなぐ',
                hint: 'DNSサーバーをONU-3のLANに、ONU-3のWANをインターネットにつなぎます。',
                check: (net) => !!ispOf(net, firstOf(net, 'dns'), null)
            },
            {
                text: 'DNSサーバーが、DHCPでグローバルIPアドレスを受け取れるようにする',
                hint: 'インターネットの設定で、ONU-3をつないだISPのDHCPを有効にします。そのあと、DNSサーバーを自動取得の設定にします。',
                check: (net) => gotIP(firstOf(net, 'dns'), GLOBAL)
            },
            {
                text: `DNSサーバーに、${HOST} の名前でWebサーバーのIPアドレスを登録する`,
                hint: 'DNSサーバーの「設定」を開くと、DNSテーブルがあります。ホスト名とIPアドレスの組を入れます。',
                advise: (net) => {
                    const table = (firstOf(net, 'dns') || {}).dnsTable || {};
                    if (HOST in table) return '登録したIPアドレスが、Webサーバーのものとちがいます。Webサーバーの下に出ているIPアドレスと見比べましょう。';
                    return Object.keys(table).some(k => k !== 'localhost') ? `ホスト名が ${HOST} になっているか、1文字ずつ確かめましょう。` : null;
                },
                check: (net) => {
                    const d = firstOf(net, 'dns'), web = firstOf(net, 'server');
                    return !!d && !!web && !!ip(web) && (d.dnsTable || {})[HOST] === ip(web);
                }
            },
            {
                text: 'PC-1からWebサーバーへ、名前を使ってHTTP通信をする',
                hint: '宛先を選ぶときに「ホスト名」に切り替えて、登録した名前を選びます。はじめにDNSサーバーへ問い合わせるようすを見ましょう。',
                retry: 'Webサーバーに届きませんでした。DNSサーバーに登録した内容を見直しましょう。',
                http: (net, p) => p.ok && p.from.name === 'PC-1' && p.to.type === 'server' && p.host === HOST
            }
        ]
    };

    const onePCandServer = (net) => {
        for (const a of ofType(net, 'pc')) for (const b of ofType(net, 'server')) if (linked(net, a, b)) return [a, b];
        return null;
    };
    const pcToServer = (p) => p.ok && p.from.type === 'pc' && p.to.type === 'server';
    const httpTcp = {
        id: 'http-tcp',
        title: '⑥ HTTPとTCPのパケットを見る',
        desc: 'PCとWebサーバーを直接つなぎ、Webページを1回見るあいだに、どんなパケットがやりとりされるかを調べます。',
        quiz: { href: '/quiz/network-scenario-http-tcp', label: 'ネットワークシナリオ課題⑥', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: 'TCPの接続からHTTPのやりとりまで見られました！',
        steps: [
            {
                text: 'PCとWebサーバーを1台ずつ置いて、直接つなぐ',
                hint: '上にある機器を下へドラッグし、端子どうしをケーブルでつなぎます。',
                check: (net) => !!onePCandServer(net)
            },
            {
                text: '2台に、同じネットワークのIPアドレスを設定する',
                hint: 'DHCPのチェックを外して入力します。アドレスは自分で決めてかまいません。サブネットマスクは、2台とも同じにします。',
                check: (net) => {
                    const pair = onePCandServer(net);
                    return !!pair && sameNetwork(pair[0], pair[1]);
                }
            },
            {
                text: 'PCからWebサーバーへ、Pingを通す',
                hint: 'HTTPを試す前に、まず通信できることを確かめます。',
                retry: 'Pingが通りませんでした。2台のIPアドレスとサブネットマスクを見直しましょう。',
                ping: (net, p) => pcToServer(p)
            },
            {
                text: 'PCからWebサーバーへ、HTTP通信をする',
                hint: 'もう一度「Ping」を押してPingを終えてから、「HTTP」を押します。リクエスト（要求）とレスポンス（応答）が行き来します。',
                retry: 'この設定では、Webサーバーに届きません。IPアドレスを見直しましょう。',
                http: (net, p) => pcToServer(p)
            },
            {
                text: '「TCP詳細」をオンにする',
                hint: '画面の下にある「TCP詳細」にチェックを入れます。',
                check: (net) => net.tcpDetailsVisible === true
            },
            {
                text: 'もう一度HTTP通信をして、さっきとのちがいを見る',
                hint: 'HTTPのデータを送る前に、SYN・SYN-ACK・ACK の3つがやりとりされます。速くて見えないときは「速度」を下げましょう。',
                retry: 'この設定では、Webサーバーに届きません。IPアドレスを見直しましょう。',
                http: (net, p) => pcToServer(p) && net.tcpDetailsVisible === true
            }
        ]
    };

    // ⑦：192.168.1.0/24 を16個に分ける（/28）。答えの数値は、手順・ヒント・助言に書かない
    const SIZE = 16, MASK = '255.255.255.240', BASE = '192.168.1.';
    const last = (addr) => (String(addr || '').startsWith(BASE) && toNum(addr) !== null ? Number(addr.trim().slice(BASE.length)) : null);
    // n 個目のネットワークの k 番目のアドレスか（k = 1 が最初のホスト、SIZE - 2 が最後のホスト）
    const isHost = (addr, n, k) => last(addr) === (n - 1) * SIZE + k;
    const inNet = (addr, n) => last(addr) !== null && last(addr) > (n - 1) * SIZE && last(addr) < n * SIZE - 1;
    const maskAdvice = 'サブネットマスクを見直しましょう。16個に分けるために、ネットワーク部を何ビットのばしますか。';
    const lanStep = (lan, n, text, hint) => ({
        text, hint,
        check: (net) => {
            const c = (firstOf(net, 'router') || { config: {} }).config[lan];
            return !!c && isHost(c.ipAddress, n, 1) && c.subnetMask === MASK;
        },
        advise: (net) => {
            const c = (firstOf(net, 'router') || { config: {} }).config[lan];
            const before = lan === 'lan1' ? '192.168.1.1' : '192.168.2.1';
            if (!c || (c.ipAddress === before && c.subnetMask === '255.255.255.0')) return null;
            if (c.subnetMask !== MASK) return maskAdvice;
            return `${lan.toUpperCase()}のIPアドレスを見直しましょう。ネットワークアドレスの、1つ後ろのアドレスです。`;
        }
    });
    const pcStep = (name, n, lan, ok, text, hint, where) => ({
        text, hint,
        check: (net) => {
            const pc = byName(net, name), r = firstOf(net, 'router');
            return !!pc && !!r && pc.config.dhcpEnabled !== true && ok(net, ip(pc)) && pc.config.subnetMask === MASK
                && pc.config.defaultGateway === r.config[lan].ipAddress;
        },
        advise: (net) => {
            const pc = byName(net, name);
            if (!pc || (pc.config.subnetMask === '255.255.255.0' && ['192.168.1.100', '192.168.1.101', '192.168.2.100'].includes(ip(pc)))) return null;
            if (pc.config.dhcpEnabled === true) return 'このシナリオでは、DHCPのチェックを外して、自分で計算したアドレスを入れます。';
            if (pc.config.subnetMask !== MASK) return maskAdvice;
            if (!ok(net, ip(pc))) return `${name}のIPアドレスを見直しましょう。${where}`;
            return 'デフォルトゲートウェイを見直しましょう。同じネットワークの出入り口になる、ルーターのアドレスです。';
        }
    });
    const unused = (net, addr) => net.devices.filter(d => ip(d) === addr).length === 1
        && ofType(net, 'router').every(r => ['lan1', 'lan2', 'lan3'].every(k => !r.config[k] || r.config[k].ipAddress !== addr));
    const subnet = {
        id: 'subnet',
        title: '⑦ ネットワークを分割する',
        desc: '192.168.1.0/24 のネットワークを、同じ大きさの16個に分けます。1つ目と2つ目のネットワークを使って、通信できる組とできない組を確かめましょう。アドレスは自分で計算します。',
        json: '/network-simulator/exercises/network-construction-7-problem.json',
        quiz: { href: '/quiz/network-scenario-subnet', label: 'ネットワークシナリオ課題⑦', text: '{link}に提出すると、修了証がもらえます。' },
        doneText: '分割したネットワークのしくみを確かめられました！',
        steps: [
            lanStep('lan1', 1,
                'ルーターのLAN1を、1つ目のネットワークの「最初のホストアドレス」にする',
                '2を何回かけると16になるでしょうか。その数だけ、ネットワーク部が長くなります。サブネットマスクも、それに合わせて計算します。'),
            lanStep('lan2', 2,
                'ルーターのLAN2を、2つ目のネットワークの「最初のホストアドレス」にする',
                '残ったホスト部のビット数から、1つのネットワークにアドレスが何個あるかを求めます。その個数だけ進んだところから、次のネットワークが始まります。'),
            pcStep('PC-1', 1, 'lan1', (net, a) => isHost(a, 1, SIZE - 2),
                'PC-1を、1つ目のネットワークの「最後のホストアドレス」にする',
                'いちばん最後のアドレスはブロードキャストアドレスなので、機器には使えません。サブネットマスクとデフォルトゲートウェイも設定します。',
                'ブロードキャストアドレスの、1つ前のアドレスです。'),
            pcStep('PC-3', 2, 'lan2', (net, a) => isHost(a, 2, SIZE - 2),
                'PC-3を、2つ目のネットワークの「最後のホストアドレス」にする',
                'PC-3は、ルーターのLAN2につながっています。デフォルトゲートウェイは、どの端子のアドレスになるでしょうか。',
                '2つ目のネットワークの、ブロードキャストアドレスの1つ前です。'),
            pcStep('PC-2', 2, 'lan2', (net, a) => inNet(a, 2) && unused(net, a),
                'PC-2を、2つ目のネットワークの、まだ使っていないホストアドレスにする',
                'ケーブルは、スイッチ-1につないだままにします。サブネットマスクとデフォルトゲートウェイは、PC-3と同じです。',
                '2つ目のネットワークの中で、ほかの機器と重ならないアドレスにします。'),
            {
                text: 'PC-1からPC-3へPingを送り、通ることを確かめる',
                hint: 'ちがうネットワークですが、間にルーターがあります。',
                retry: 'Pingが通りませんでした。PC-1を送信元、PC-3を宛先にします。それでも通らないときは、設定を見直しましょう。',
                ping: (net, p) => p.ok && p.from.name === 'PC-1' && p.to.name === 'PC-3'
            },
            {
                text: 'PC-1からPC-2へPingを送り、失敗することを確かめる',
                hint: '同じスイッチにつながっている2台です。どうして通らないのか考えてみましょう。',
                ping: (net, p) => !p.ok && p.from.name === 'PC-1' && p.to.name === 'PC-2'
            },
            {
                text: 'PC-2からPC-3へPingを送り、失敗することを確かめる',
                hint: 'IPアドレスは同じネットワークの2台です。つながっている場所を見てみましょう。',
                ping: (net, p) => !p.ok && p.from.name === 'PC-2' && p.to.name === 'PC-3'
            }
        ]
    };

    window.NET_SCENARIOS = [pcLan, trouble, twoLan, webServer, dns, httpTcp, subnet];

    // 手順を進める（画面と、テストで使う）。st は { steps: [bool] }、sent は Ping・HTTP の結果（なければ null。http: true ならHTTP）
    // 返り値は、今回クリアした手順の番号と、うまくいっていないときの助言
    window.NetScenarioJudge = {
        advance(sc, st, net, sent) {
            const cleared = [];
            let retry = null;
            for (let i = st.steps.findIndex(d => !d); i >= 0 && i < sc.steps.length; i++) {
                const step = sc.steps[i];
                const want = step.ping || step.http;
                let ok = false;
                if (want) {
                    if (sent && !!sent.http === !!step.http) {
                        ok = !!want(net, sent);
                        if (!ok && step.retry && !sent.ok) retry = step.retry;
                    }
                    sent = null;    // 1回の通信で進むのは1つの手順だけ
                } else {
                    ok = !!step.check(net);
                    if (!ok && step.advise) retry = step.advise(net);
                }
                if (!ok) break;
                st.steps[i] = true;
                cleared.push(i);
            }
            return { cleared, retry };
        }
    };
})();
