/* 기본 파라미터 — 원본: gadong-plan code/allocator_v29.py, dest_items_v29.py, params.yaml (확정안 v30 기준).
   화면에서 수정할 수 있고, 수정본은 JSON으로 내보내기/불러오기 가능. */
(function (root) {
  const GP = root.GP || (root.GP = {});

  GP.DEFAULT_PARAMS = {
    version: 'v30',
    year: 2026,
    months: [10, 11, 12],            // 계획 분기(연속 3개월)
    lines: ['1CGL', '2CGL'],
    lineFamilies: { '1CGL': ['AL', 'AZ'], '2CGL': ['AL', 'MAC'] },   // 라인별 강종군(M/C 대상)
    alloyFamily: { 'AL': 'AL', 'AL-STS': 'AL', 'AL-LG': 'AL', 'AZ': 'AZ', 'MAC': 'MAC' },
    allowed: { '1CGL': ['AL', 'AZ', 'AL-LG'], '2CGL': ['AL', 'MAC', 'AL-STS'] },

    // 시간손실(분). params.yaml 시간손실 절
    // 11/9 사용자: 실측 보정 = 7/2~10/1(13주, 10/2 보고 656·799.5 / 6.8·6.2 / 16.7·23.7) + 10/1~11/4(35일, 1CGL M/C 10/21 누락 고친 뒤 531.5·845 / 3.83·7.2 / 2.51·14.6)을 가동일·건수로 가중. M/C·더미 같이 바꿈. 예전 546.4·635 / 21·25.82 / 18.46·25.72
    switchDummy: { '1CGL': 614.5, '2CGL': 811.0 },       // 강종전환 M/C 1회(1CGL 12회·2CGL 8회 가중)
    nonfamDummy: { '1CGL': 5.97, '2CGL': 6.48 },         // 비강종 더미, 가동일당(126일 가중)
    equipDown: { '1CGL': 12.76, '2CGL': 21.17 },         // 설비정지, 가동일당(126일 가중)
    restartFamchg: { '1CGL': 462, '2CGL': 719 },         // S/D 재가동 — 강종 바뀜
    restartSame: { '1CGL': 106, '2CGL': 295 },           // S/D 재가동 — 같은 강종

    // 12/2 사용자 결정(data/plan_conditions.json cgl-mc-weekday): M/C · S/D 는 금 · 토 · 일 · 공휴일 금지, 월요일 가능. 요일 = 0 일 ~ 6 토
    mcNoDow: [],        // 12/22 사용자 '규칙 없애 — 이제 우리가 정하는 게 아니라 다른 부서에서 주는 걸로 가동을 짠다': M/C · S/D 금지 요일(금 · 토 · 일) · 공휴일 규칙 끔. 예전 값 [5, 6, 0]
    mcNoDates: [],      // 예전 값 ['2026-12-25', '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01']

    // 정기수리(S/D). 여러 건 가능
    shutdowns: [{ line: '2CGL', start: '2026-11-23', end: '2026-12-06' }],

    // 계획 전제
    initFamily: { '1CGL': 'AL', '2CGL': 'AL' },          // 첫날 강종. '' = 자유
    releaseDays: 15,                                     // 마감 N일 전부터 생산 가능 = 상한(11/9 회의 15일, 25일 폐기) — 대수리 등 정지 직전은 정지 일수만큼 예외
    releaseDaysCls: { '자동차수출': 45, '자동차내수': 45 },  // 부서별 상한(TF 목표 일수 — 11/9 회의 '그대로 둠'), 없으면 releaseDays
    releaseDaysGrade: {'도금수출|AL': 15, '도금수출|AL-LG': 15, '도금수출|AZ': 8, '도금수출|MAC': 8, '도금국내|AL': 25, '도금국내|AL-LG': 25, '도금국내|AZ': 13, '도금국내|MAC': 13, '자동차수출|AL': 35, '자동차수출|AL-LG': 35, '자동차수출|AZ': 35, '자동차수출|MAC': 40, '자동차수출|AL-STS': 40, '자동차내수|AL': 35, '자동차내수|AL-LG': 35, '자동차내수|AZ': 35, '자동차내수|MAC': 40, '자동차내수|AL-STS': 40},   // 11/24 사용자 '세분한 값으로 통일': 부서|강종 세분 일수(월말 목표와 같은 값 = cglplan/tf_rules.json grade, tfrules.release_grade) — 가장 먼저
    releaseDaysAlloy: { 'AL-STS': 30 },                  // 강종별 상한(TF AL-STS 30일) — 부서보다 먼저
    releaseExempt: ['자가재'],                            // 제한 없는 부서
    firstWindowPrevMonth: true,                          // 첫 달 1~5일 선적분은 전월 생산으로 가정
    restartPenalty: 1000,                                // 2단계: 재가동 강종변경 1회 = 선생산 N톤·일 (1단계 판단 고정용 보조항)
    timeLimit1: 1800, timeLimit2: 1800,                  // 초
    phase2Mode: 'fast',                                  // 'fast' = 전환일 ±7일 창 반복(수십 초), 'exact' = 전체 탐색·최적 증명(수 분)
    phase2Window: 7,
    // 11/13 사용자 승인: 2CGL MAC 월 1회(매달 day일 시작·len일, dayOf = 달별 시작일) · 그 외 M/C 없음 · AL-STS 는 월초·월말 칸(slots 일)에만,
    // MAC→AL 복귀 뒤 gap일 금지, 칸당 연속 최대 cap t · 지연 기준 = 칸 끝. 재계획 옵션 macRule 로 켬(tools/order_replan: data/plan_conditions.json cgl2-mac-window·cgl2-alsts-* use=apply)
    macRule: { line: '2CGL', from: '2027-01-01', fam: 'MAC', base: 'AL', day: 11, dayOf: { '2027-01': 12 }, len: 11, alloy: 'AL-STS', slots: [[3, 13], [22, 30]], gap: 2, cap: 3500 },   // 11/16 사용자 판생 예(10월 9~11·24~27일): 칸 고정 4~9·24~28 → 실적(25.10~26.11 런 26개 시작 3~11일·22~27일, 2~6일) 기준 넓힘

    // 생산속도(t/분). 10/30 사용자 '실적 기준 통일, 26년 1월부터': 라인·강종 평균 = 2026.1~ 실적 하루 생산량(M/C·정지 날·더미 제외, tools/rate_actual.py)
    // 11/9 다시 맞춤: rateBase = 실적 하루 생산량 ÷ (1440 − 설비정지 − 비강종 더미, 11/9 실측 12.76·5.97 / 21.17·6.48) — 1CGL AL 708·AZ 758, 2CGL AL 944·MAC 973t/일(11/9 기준).
    // 예전 값은 옛 손실(18.46·21 / 25.72·25.82)로 맞춘 것이라 손실만 바꾸면 하루 능력이 1.5~1.7% 커졌음. rateDept 는 같은 비율(라인·강종별)로 — 부서 간 상대 속도 그대로
    rateBase: {
      '1CGL|AL': 0.498146, '1CGL|AZ': 0.533326, '1CGL|AL-LG': 0.498146,
      '2CGL|AL': 0.668390, '2CGL|MAC': 0.688923, '2CGL|AL-STS': 0.668390,
    },
    rateDept: {
      '1CGL|AL|도금국내': 0.501499, '1CGL|AL|도금수출': 0.504924, '1CGL|AL|자가재': 0.474773,
      '1CGL|AL|자동차내수': 0.421447, '1CGL|AL|자동차수출': 0.421152,
      '1CGL|AZ|도금국내': 0.469513, '1CGL|AZ|도금수출': 0.494243, '1CGL|AZ|자가재': 0.534860, '1CGL|AZ|자동차내수': 0.414042,
      '2CGL|AL-STS|자동차내수': 0.575777, '2CGL|AL-STS|자동차수출': 0.623602,
      '2CGL|AL|도금국내': 0.506977, '2CGL|AL|도금수출': 0.729621, '2CGL|AL|자가재': 0.546342,
      '2CGL|AL|자동차내수': 0.679628, '2CGL|AL|자동차수출': 0.970234,
      '2CGL|MAC|도금국내': 0.669819, '2CGL|MAC|도금수출': 0.825561, '2CGL|MAC|자가재': 0.559492,
      '2CGL|MAC|자동차내수': 0.879910, '2CGL|MAC|자동차수출': 0.744304,
    },

    // 배선일정 권역 별칭(판매계획 괄호 안 국가 → 배선일정 권역)
    sailAlias: { '인도': '서남아' },
    sailPrefixes: ['', '북미_', '미국_'],
    sailFamily: { 'ALCOSTA': 'AL', 'AZ': 'AZ', 'PosMAC': 'MAC', 'AL-STS': 'AL-STS' },
  };

  /* 판매계획 시트 해석 규칙. sub = 합계행의 "상세" 키(J열). children = 합계행 바로 위 행들 중 쓰는 라벨
     ([라벨, 목적지명] 또는 라벨). self = 합계행 자체가 한 항목. 자식 합 ≠ 합계행이면 경고(양식 변경 감지). */
  const EXP_REGIONS = ['중국', '유럽', '서부', '동부', '걸프', '캐나다', '서남아', '중남미', '중동', '일본', '동남아', '대양주', '아프리카', '기타'];
  GP.SALES_SPEC = {
    sections: [
      { id: 'dom', match: '도금판매', totals: ['ALCOSTA 직판 계', '도금판매그룹 계(천원)'] },
      { id: 'exp', match: '도금수출', totals: ['ALCOSTA 계', '수출 계($)', '도금수출그룹 계(천원)'] },
      { id: 'auto', match: '자동차', totals: ['내수', '수출($)', '직판(천원)', '자동차강판판매 계(천원)'] },
    ],
    groups: [
      { sec: 'dom', sub: '도금국내::내수::MAC', cls: '도금국내', alloy: 'MAC', children: ['패턴맥', '건재용', '가전용', '자동차용', '임가공 이관/컬러소재용'] },
      { sec: 'dom', sub: '도금국내::내수::AZ', cls: '도금국내', alloy: 'AZ', children: ['건재용', '가전용', '컬러소재용', '기타'] },
      { sec: 'dom', sub: '도금국내::내수::AL', cls: '도금국내', alloy: 'AL', children: ['실수요', '건재용(유통)', '페일캔용', ['가전용', '가전용', 'AL-LG']] },   // 가전용 직판 = 1CGL 전용(품목별 적용 라인, 2026-10-13 사용자 결정) → 1CGL 전용 강종 AL-LG 로
      { sec: 'exp', sub: '도금수출::수출::MAC', cls: '도금수출', alloy: 'MAC', sail: '도금수출', children: EXP_REGIONS, info: ['북미'] },
      { sec: 'exp', sub: '도금수출::수출::A Z', cls: '도금수출', alloy: 'AZ', sail: '도금수출', children: EXP_REGIONS, info: ['북미'] },
      { sec: 'exp', sub: '도금수출::수출::일반 AL', cls: '도금수출', alloy: 'AL', sail: '도금수출', children: EXP_REGIONS, info: ['북미', '가공센터', '기타(유통/실수요)'] },
      { sec: 'auto', sub: '자동차::내수::MAC', cls: '자동차내수', alloy: 'MAC', self: 'MAC 내수' },
      { sec: 'auto', sub: '자동차::내수::ALCOSTA', cls: '자동차내수', alloy: 'AL', children: [['(자동차)', '자동차'], ['(파이프)', '파이프'], ['(유통)', '유통']] },
      { sec: 'auto', sub: '자동차::내수::AL-STS', cls: '자동차내수', alloy: 'AL-STS', children: [['(세종/포레시아/세정/우신/대지)', '세종/포레시아/세정/우신/대지'], ['(디젠스/창신/국일)', '디젠스/창신/국일'], ['(유통)', '유통']] },
      { sec: 'auto', sub: '자동차::수출::AL', cls: '자동차수출', alloy: 'AL', sail: '자동차', children: ['멕시코', '서남아', '동남아'] },
      { sec: 'auto', sub: '자동차::수출::AL-STS(중국, 베트남)', cls: '자동차수출', alloy: 'AL-STS', sail: '자동차', self: '중국·베트남', selfSail: 'AL-STS(중국, 베트남)' },
      { sec: 'auto', sub: '자동차::수출::MAC', cls: '자동차수출', alloy: 'MAC', sail: '자동차', children: [['멕시코(중남미)', '멕시코'], ['기타(중국, 인도)', '중국·인도']] },
      { sec: 'auto', sub: '자동차::내수::임가공', cls: '자동차내수', alloy: 'AL-STS', children: [['AL-STS', '임가공']] },
    ],
  };

  GP.clone = (o) => JSON.parse(JSON.stringify(o));
  if (typeof module !== 'undefined') module.exports = GP;
})(typeof self !== 'undefined' ? self : globalThis);
