import { router } from 'expo-router';

import { ConfirmAction } from '../../components/confirm-action';
import { removeAccount } from '../../lib/account-status';

// Deletes the account with everything in it (AAP-72). Then the platform is
// locked, and the platform layout gives way to the calculator.
export default function DeleteAccountScreen() {
  return (
    <ConfirmAction
      title="Удалить аккаунт?"
      text="Все обращения и переписка будут удалены, а ID и фраза перестанут работать. Отменить это нельзя. После удаления откроется калькулятор."
      confirmTitle="Удалить аккаунт"
      failedTo="удалить"
      danger
      onConfirm={removeAccount}
      onCancel={() => router.back()}
    />
  );
}
