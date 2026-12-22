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
    "reactionChecks": 132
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
          "pairs": 17,
          "rises": 11,
          "rate": 64.7,
          "missed": 26,
          "missedRate": 100
        },
        {
          "label": "휴게 실시",
          "shifts": 154,
          "pairs": 123,
          "rises": 29,
          "rate": 23.6,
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
          "pairs": 62,
          "rises": 23,
          "rate": 37.1,
          "missed": 13,
          "missedRate": 16.7
        },
        {
          "label": "재확인 없었음",
          "shifts": 102,
          "pairs": 78,
          "rises": 17,
          "rate": 21.8,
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
          "shifts": 57,
          "pairs": 54,
          "rises": 19,
          "rate": 35.2,
          "missed": 8,
          "missedRate": 14
        },
        {
          "label": "회복감 3~5점",
          "shifts": 103,
          "pairs": 86,
          "rises": 21,
          "rate": 24.4,
          "missed": 14,
          "missedRate": 13.6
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
          "pairs": 19,
          "rises": 6,
          "rate": 31.6,
          "missed": 4,
          "missedRate": 15.4
        },
        {
          "label": "그 외 완료",
          "shifts": 106,
          "pairs": 95,
          "rises": 28,
          "rate": 29.5,
          "missed": 16,
          "missedRate": 15.1
        }
      ]
    }
  ],
  "paired": {
    "people": 37,
    "groups": [
      {
        "label": "높음",
        "burden": 29.3,
        "delta": 0.7,
        "count": 58
      },
      {
        "label": "보통",
        "burden": 24.4,
        "delta": 0.5,
        "count": 66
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
