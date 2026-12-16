// ネットワーク構築シミュレータ：シナリオのデータ
// シナリオを追加するときは、このファイルの NET_SCENARIOS に足すだけでよい。
//
// 手順は上から順番に進み、一度クリアした手順は戻らない（途中でつなぎ方を変えるシナリオがあるため）。
//   check(net)      … 今の構成がその手順を満たしているか。net は「💾 保存」のJSONと同じ形
//   ping(net, p)    … Pingを送る手順。p は { ok, from, to }（from・to は net の機器）。通った・失敗したを見て返す
//   retry           … Pingの手順で、求めているのとちがう結果だったときに出す助言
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
    const named = (p, a, b) => (p.from.name === a && p.to.name === b) || (p.from.name === b && p.to.name === a);

    // ---------- シナリオ ----------
    const pcLan = {
        id: 'pc-lan',
        title: '① PCをつないでPingを通す',
        desc: 'PC2台をケーブルで直接つなぎ、通信できるか確かめます。そのあとスイッチを使って、3台のLANに広げましょう。',
        quiz: { href: '/quiz/network-construction', label: 'ネットワーク構築課題①', text: '同じ考え方で、{link}に挑戦しましょう。' },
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
        quiz: { href: '/quiz/network-troubleshooting', label: 'ネットワーク構築課題②', text: '「💾 保存」したJSONを{link}に提出すると、修了証がもらえます。' },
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

    window.NET_SCENARIOS = [pcLan, trouble];

    // 手順を進める（画面と、テストで使う）。st は { steps: [bool] }、ping は Ping の結果（なければ null）
    // 返り値は、今回クリアした手順の番号と、Pingの結果がちがったときの助言
    window.NetScenarioJudge = {
        advance(sc, st, net, ping) {
            const cleared = [];
            let retry = null;
            for (let i = st.steps.findIndex(d => !d); i >= 0 && i < sc.steps.length; i++) {
                const step = sc.steps[i];
                let ok = false;
                if (step.ping) {
                    if (ping) {
                        ok = !!step.ping(net, ping);
                        if (!ok && step.retry && !ping.ok) retry = step.retry;
                    }
                    ping = null;    // 1回のPingで進むのは1つの手順だけ
                } else {
                    ok = !!step.check(net);
                }
                if (!ok) break;
                st.steps[i] = true;
                cleared.push(i);
            }
            return { cleared, retry };
        }
    };
})();
