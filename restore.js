// STEP-DIAL v0.9: 검증된 백업으로 전체 데이터 교체
function validateBackup(data) {
  if (!data || data.version !== 1) throw new Error("백업 형식 오류");
  return validateDatabase(data);
}

async function restoreBackup(input) {
  if (running || databaseBusy || privacyBusy) {
    alert("측정 또는 저장을 먼저 종료하세요.");
    input.value = "";
    clearBackupPasswords();
    return;
  }
  const file = input.files[0];
  if (!file) { clearBackupPasswords(); return; }
  const expectedRaw = storageSnapshot;
  try {
    if (!storageSnapshotKnown) throw new Error("저장소를 읽을 수 없습니다. 새로고침 후 다시 시도하세요.");
    if (file.size > 15000000) throw new Error("파일이 너무 큽니다.");
    const parsed = JSON.parse(await file.text());
    let decoded = parsed;
    if (parsed?.format === "STEP-DIAL-ENCRYPTED") {
      if (running || databaseBusy || privacyBusy) throw new Error("다른 작업을 먼저 종료하세요.");
      privacyBusy = true;
      try { decoded = await decryptSDBackup(parsed, el("backupPassword").value); }
      finally { privacyBusy = false; }
    } else if (file.size > 10000000) throw new Error("평문 파일이 너무 큽니다.");
    const next = validateBackup(decoded);
    if (running || databaseBusy || privacyBusy) throw new Error("측정 또는 저장을 먼저 종료하세요.");
    if (expectedRaw !== storageSnapshot || !databaseIsCurrent()) {
      throw new Error("파일을 읽는 동안 데이터가 변경되었습니다. 다시 시도하세요.");
    }
    if (!confirm(`현재 회원 및 기록 전체를 교체합니다. 복원할 회원 ${next.members.length}명, 기록 ${next.records.length}건.${legacyRecordCount(next.records)?` 범위 밖 과거 기록 ${legacyRecordCount(next.records)}건은 원본 그대로 보존되며 재측정을 권장합니다.`:""} 계속할까요?`)) return;
    if (!(await commitDatabase(next, {restore: true, expectedRaw}))) return;
    activeMemberId = "";
    resetMeasurement();
    clearAssessmentInputs();
    renderMembers();
    el("saveMessage").textContent = "백업 복원 완료";
    alert("백업 복원 완료");
  } catch (error) {
    alert("복원 실패: " + error.message);
  } finally {
    input.value = "";
    clearBackupPasswords();
    updatePrivacyRecovery();
  }
}
