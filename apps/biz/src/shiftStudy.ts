// 가상 4월 야간 근무 분석 집계. scripts/generate-shift-study.mjs --write로 다시 만듭니다.
export const shiftStudy = {
  "period": "2026년 4월",
  "workers": 50,
  "shifts": 180,
  "responses": {
    "pairs": 140,
    "rises": 40,
    "rate": 28.6,
    "preChecks": 160,
    "reactionChecks": 126
  },
  "byIntensity": [
    {
      "label": "높음",
      "shifts": 80,
      "pairs": 60,
      "rises": 24,
      "rate": 40,
      "missed": 16,
      "missedRate": 20
    },
    {
      "label": "보통",
      "shifts": 100,
      "pairs": 80,
      "rises": 16,
      "rate": 20,
      "missed": 10,
      "missedRate": 10
    }
  ],
  "observations": [
    {
      "label": "휴게 누락 여부",
      "note": "예정 휴게 60분을 전혀 갖지 못한 경우를 누락으로 기록합니다. 일부 늦게라도 쉰 경우는 다른 그룹에 포함됩니다.",
      "groups": [
        {
          "label": "휴게 누락",
          "shifts": 26,
          "pairs": 23,
          "rises": 10,
          "rate": 43.5,
          "missed": 26,
          "missedRate": 100
        },
        {
          "label": "휴게 실시",
          "shifts": 154,
          "pairs": 117,
          "rises": 30,
          "rate": 25.6,
          "missed": 0,
          "missedRate": 0
        }
      ]
    },
    {
      "label": "작업 중 재확인 여부",
      "note": "수량·외관, 번호·봉인 확인에 재대조가 있었던 근무를 분리했습니다. 기본 작업량과 날씨도 다를 수 있습니다.",
      "groups": [
        {
          "label": "재확인 있었음",
          "shifts": 78,
          "pairs": 56,
          "rises": 19,
          "rate": 33.9,
          "missed": 13,
          "missedRate": 16.7
        },
        {
          "label": "재확인 없었음",
          "shifts": 102,
          "pairs": 84,
          "rises": 21,
          "rate": 25,
          "missed": 13,
          "missedRate": 12.7
        }
      ]
    },
    {
      "label": "근무 전 회복감",
      "note": "자가 점검에서 회복감 1~2점을 선택한 근무를 비교했습니다. 퇴근 후 응답까지 남긴 건수를 사용합니다.",
      "groups": [
        {
          "label": "회복감 1~2점",
          "shifts": 59,
          "pairs": 45,
          "rises": 14,
          "rate": 31.1,
          "missed": 7,
          "missedRate": 11.9
        },
        {
          "label": "회복감 3~5점",
          "shifts": 101,
          "pairs": 95,
          "rises": 26,
          "rate": 27.4,
          "missed": 18,
          "missedRate": 17.8
        }
      ]
    },
    {
      "label": "근무 전 반응 테스트",
      "note": "평소 응답 시간보다 20% 이상 느린 경우를 나눈 가상 비교입니다. 참여한 응답끼리 비교합니다.",
      "groups": [
        {
          "label": "평소보다 20% 이상 느림",
          "shifts": 26,
          "pairs": 21,
          "rises": 8,
          "rate": 38.1,
          "missed": 4,
          "missedRate": 15.4
        },
        {
          "label": "그 외 완료",
          "shifts": 100,
          "pairs": 90,
          "rises": 24,
          "rate": 26.7,
          "missed": 17,
          "missedRate": 17
        }
      ]
    }
  ],
  "paired": {
    "people": 38,
    "groups": [
      {
        "label": "높음",
        "burden": 28.6,
        "delta": 0.7,
        "count": 60
      },
      {
        "label": "보통",
        "burden": 24.4,
        "delta": 0.4,
        "count": 70
      }
    ]
  },
  "weather": [
    {
      "label": "맑음",
      "shifts": 96,
      "rechecks": 43,
      "delayed": 12,
      "avgWork": 26.5
    },
    {
      "label": "강풍·비·안개",
      "shifts": 84,
      "rechecks": 35,
      "delayed": 18,
      "avgWork": 26.5
    }
  ],
  "gapReasons": [
    {
      "label": "입항 일정 변경 후 교대 미조정",
      "shifts": 3
    },
    {
      "label": "호출 교대 인력 공백",
      "shifts": 23
    }
  ]
}
