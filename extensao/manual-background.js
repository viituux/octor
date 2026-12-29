chrome.runtime.onMessage.addListener((message, _sender, respond) => {
  if (!['START_MANUAL', 'CONTINUE_MANUAL', 'STOP_MANUAL', 'PING_MANUAL', 'REVIEW_MANUAL_AGENT'].includes(message.action)) return false;
  respond({success: false, error: 'Manual por URL está desativado nesta versão do OCTOR.'});
  return false;
});