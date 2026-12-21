import { useState } from 'react'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { Dialog } from './ui.tsx'

// 점검 내용은 창이 열려 있는 동안에만 사용한다. 공유 저장소, 일정, 요청 사유로 보내지 않는다.
const prompts = [
  '다리나 허리가 뻐근한가요?',
  '손이 떨리거나 몸이 무거운가요?',
  '추위로 몸이 굳었나요?',
  '눈 피로나 두통이 있나요?',
  '속이 메스껍거나 울렁거리나요?',
  '검수에 집중하기 어렵나요?',
]
const caution =
  '이 화면은 근무 전 자가 점검용입니다. 의료 진단이나 근무 적합성 판정에 사용할 수 없습니다.'
export function Preflight({ close }: { close: () => void }) {
  const [step, setStep] = useState<'first' | 'stop' | 'items' | 'result'>('first')
  const [values, setValues] = useState<number[]>(() => prompts.map(() => -1))
  const complete = values.every((x) => x >= 0)
  const selected = prompts.filter((_, i) => values[i] > 0)
  return (
    <Dialog title="근무 전 몸 상태 확인" onDismiss={close}>
      <div className="body rCheck">
        <div className="rPrivate">
          <ShieldCheck size={16} /> 본인만 확인 · 창을 닫으면 응답이 사라집니다.
        </div>
        {step === 'first' ? (
          <>
            <small>1 / 2　먼저 확인할 항목</small>
            <h2>어지럽거나 가슴이 답답한가요?</h2>
            <button className="outline" onClick={() => setStep('stop')}>
              예, 지금 불편해요
            </button>
            <button className="primary" onClick={() => setStep('items')}>
              아니요 <ChevronRight />
            </button>
          </>
        ) : step === 'stop' ? (
          <>
            <div className="rAlert">
              <h3>작업을 멈추고 도움을 요청하세요.</h3>
              <p>
                안전한 곳에서 주변에 알리세요. 갑작스럽고 심한 가슴 통증이 있으면 즉시 119에 도움을
                요청하세요.
              </p>
            </div>
            <a
              className="link"
              rel="noreferrer"
              target="_blank"
              href="https://health.kdca.go.kr/healthinfo/biz/health/gnrlzHealthInfo/gnrlzHealthInfo/gnrlzHealthInfoView.do?cntnts_sn=5337"
            >
              질병관리청 흉통 안내 ↗
            </a>
          </>
        ) : step === 'items' ? (
          <>
            <div className="flex">
              <small>2 / 2　몸 상태 확인</small>
              <button className="link" onClick={() => setValues(prompts.map(() => 0))}>
                모두 해당 없음
              </button>
            </div>
            {prompts.map((question, i) => (
              <div key={question} className="rQuestion" role="group" aria-label={question}>
                <b>{question}</b>
                <div>
                  {(i === 4 ? ['아니요', '예'] : ['아니요', '조금', '많이']).map((answer, k) => (
                    <button
                      key={k}
                      aria-pressed={values[i] === k}
                      onClick={() => setValues(values.map((v, j) => (i === j ? k : v)))}
                    >
                      {answer}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        ) : (
          <>
            <h2>
              {selected.length
                ? '불편하다고 답한 항목을 확인해 주세요.'
                : '불편하다고 답한 항목이 없습니다.'}
            </h2>
            {selected.map((q) => (
              <div key={q}>
                <b>{q}</b>　
                {values[prompts.indexOf(q)] === 2 ? '많이' : q === prompts[4] ? '예' : '조금'}
              </div>
            ))}
            <p>
              {selected.length
                ? '불편함이 계속되면 무리하지 말고 현장 담당자에게 지원을 요청하거나 의료진과 상담하세요.'
                : '출근 전에 작업 순서와 휴게 예정 시각을 확인하세요.'}
            </p>
          </>
        )}
        <small>{caution}</small>
      </div>
      {step !== 'first' && (
        <footer className="actions">
          <button className="outline" onClick={() => setStep(step === 'result' ? 'items' : 'first')}>
            이전
          </button>
          {step === 'items' ? (
            <button className="primary" disabled={!complete} onClick={() => setStep('result')}>
              내 응답 확인
            </button>
          ) : (
            <button className="primary" onClick={close}>
              확인하고 닫기
            </button>
          )}
        </footer>
      )}
    </Dialog>
  )
}
