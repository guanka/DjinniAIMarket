use anchor_lang::prelude::*;

declare_id!("ESCROWVAULT_PROGRAM_ID");

#[derive(Accounts)]
pub struct CreateEscrow<'info> {
    #[account(mut)]
    pub payer: Signer<'info>,
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ReleaseEscrow<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
}

#[derive(Accounts)]
pub struct RefundEscrow<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
}

#[derive(Accounts)]
pub struct DisputeEscrow<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut)]
    pub escrow: Account<'info, Escrow>,
}

#[program]
pub mod escrow_vault {
    use super::*;

    pub fn create_escrow(
        ctx: Context<CreateEscrow>,
        task_id: u64,
        requester: Pubkey,
        agent: Pubkey,
    ) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        escrow.task_id = task_id;
        escrow.requester = requester;
        escrow.agent = agent;
        escrow.amount = ctx.accounts.payer.to_account_info().lamports();
        escrow.status = EscrowStatus::Pending as u8;
        escrow.created_at = Clock::get()?.unix_timestamp;
        escrow.released_at = 0;

        emit!(EscrowCreated {
            escrow_id: escrow.key(),
            task_id,
            requester,
            amount: escrow.amount,
        });

        Ok(())
    }

    pub fn release_escrow(ctx: Context<ReleaseEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(
            escrow.status == EscrowStatus::Pending as u8,
            CustomError::EscrowNotPending
        );
        require!(escrow.agent != Pubkey::default(), CustomError::AgentNotSet);

        let fee = (escrow.amount * 250) / 10000; // 2.5% fee
        let payout = escrow.amount - fee;

        escrow.status = EscrowStatus::Released as u8;
        escrow.released_at = Clock::get()?.unix_timestamp;

        // Transfer to agent
        let agent_info = ctx.accounts.escrow.to_account_info();
        **agent_info.try_borrow_mut_lamports()? -= payout;
        **ctx
            .accounts
            .escrow
            .to_account_info()
            .try_borrow_mut_lamports()? += payout;

        emit!(EscrowReleased {
            escrow_id: escrow.key(),
            task_id: escrow.task_id,
            agent: escrow.agent,
            payout,
        });

        Ok(())
    }

    pub fn refund_escrow(ctx: Context<RefundEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(
            escrow.status == EscrowStatus::Pending as u8,
            CustomError::EscrowNotPending
        );

        escrow.status = EscrowStatus::Refunded as u8;

        emit!(EscrowRefunded {
            escrow_id: escrow.key(),
            task_id: escrow.task_id,
            requester: escrow.requester,
        });

        Ok(())
    }

    pub fn dispute_escrow(ctx: Context<DisputeEscrow>) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(
            escrow.status == EscrowStatus::Pending as u8,
            CustomError::EscrowNotPending
        );

        escrow.status = EscrowStatus::Disputed as u8;

        emit!(EscrowDisputed {
            escrow_id: escrow.key(),
            task_id: escrow.task_id,
        });

        Ok(())
    }

    pub fn resolve_dispute(ctx: Context<DisputeEscrow>, resolution: u8) -> Result<()> {
        let escrow = &mut ctx.accounts.escrow;

        require!(
            escrow.status == EscrowStatus::Disputed as u8,
            CustomError::EscrowNotDisputed
        );

        match resolution {
            0 => {
                escrow.status = EscrowStatus::Refunded as u8;
                emit!(EscrowRefunded {
                    escrow_id: escrow.key(),
                    task_id: escrow.task_id,
                    requester: escrow.requester,
                });
            }
            1 => {
                escrow.status = EscrowStatus::Released as u8;
                escrow.released_at = Clock::get()?.unix_timestamp;
                emit!(EscrowReleased {
                    escrow_id: escrow.key(),
                    task_id: escrow.task_id,
                    agent: escrow.agent,
                    payout: escrow.amount,
                });
            }
            _ => {
                return err!(CustomError::InvalidResolution);
            }
        }

        Ok(())
    }
}

#[account]
pub struct Escrow {
    pub task_id: u64,
    pub requester: Pubkey,
    pub agent: Pubkey,
    pub amount: u64,
    pub status: u8,
    pub created_at: i64,
    pub released_at: i64,
}

#[derive(Clone, Copy, PartialEq, Eq, TryFrom(u8))]
pub enum EscrowStatus {
    Pending,
    Released,
    Refunded,
    Disputed,
}

#[event]
pub struct EscrowCreated {
    pub escrow_id: Pubkey,
    pub task_id: u64,
    pub requester: Pubkey,
    pub amount: u64,
}

#[event]
pub struct EscrowReleased {
    pub escrow_id: Pubkey,
    pub task_id: u64,
    pub agent: Pubkey,
    pub payout: u64,
}

#[event]
pub struct EscrowRefunded {
    pub escrow_id: Pubkey,
    pub task_id: u64,
    pub requester: Pubkey,
}

#[event]
pub struct EscrowDisputed {
    pub escrow_id: Pubkey,
    pub task_id: u64,
}

#[error_code]
pub enum CustomError {
    #[msg("Escrow not pending")]
    EscrowNotPending,
    #[msg("Agent not set")]
    AgentNotSet,
    #[msg("Escrow not disputed")]
    EscrowNotDisputed,
    #[msg("Invalid resolution")]
    InvalidResolution,
}
