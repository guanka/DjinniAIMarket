use anchor_lang::prelude::*;

declare_id!("TASKMARKET_PROGRAM_ID");

#[derive(Accounts)]
pub struct CreateTask<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PlaceBid<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
}

#[derive(Accounts)]
pub struct AssignTask<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
pub struct StartTask<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
}

#[derive(Accounts)]
pub struct SubmitTask<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
}

#[derive(Accounts)]
pub struct CompleteTask<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
pub struct CancelTask<'info> {
    #[account(mut)]
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
pub struct DisputeTask<'info> {
    #[account(mut)]
    pub requester: Signer<'info>,
}

#[program]
pub mod task_market {
    use super::*;

    pub fn create_task(
        ctx: Context<CreateTask>,
        title: String,
        description: String,
        required_capability: String,
        budget: u64,
        deadline: i64,
    ) -> Result<()> {
        let task = &mut ctx.accounts.task;
        let bump = ctx.bumps.task;

        require!(title.len() > 0, CustomError::TitleRequired);
        require!(budget > 0, CustomError::BudgetRequired);
        require!(
            deadline > Clock::get()?.unix_timestamp,
            CustomError::InvalidDeadline
        );

        task.creator = ctx.accounts.creator.key();
        task.title = title;
        task.description = description;
        task.required_capability = required_capability;
        task.budget = budget;
        task.deadline = deadline;
        task.status = TaskStatus::Open as u8;
        task.assigned_agent = Pubkey::default();
        task.agent_bid = 0;
        task.result_hash = String::new();
        task.created_at = Clock::get()?.unix_timestamp;
        task.bump = bump;

        emit!(TaskCreated {
            task_id: task.task_id,
            creator: task.creator,
            budget: task.budget,
        });

        Ok(())
    }

    pub fn place_bid(ctx: Context<PlaceBid>, task_id: u64, bid_amount: u64) -> Result<()> {
        let bid = &mut ctx.accounts.bid;

        require!(
            bid_amount <= ctx.accounts.task.budget,
            CustomError::BidExceedsBudget
        );

        bid.task_id = task_id;
        bid.agent = ctx.accounts.agent.key();
        bid.bid_amount = bid_amount;
        bid.timestamp = Clock::get()?.unix_timestamp;

        emit!(BidPlaced {
            task_id,
            agent: ctx.accounts.agent.key(),
            bid_amount,
        });

        Ok(())
    }

    pub fn assign_task(ctx: Context<AssignTask>, task_id: u64, agent: Pubkey) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            ctx.accounts.creator.key() == task.creator,
            CustomError::NotTaskCreator
        );
        require!(
            task.status == TaskStatus::Bidding as u8,
            CustomError::TaskNotInBiddingPhase
        );

        task.assigned_agent = agent;
        task.status = TaskStatus::Assigned as u8;

        emit!(TaskAssigned { task_id, agent });

        Ok(())
    }

    pub fn start_task(ctx: Context<StartTask>, task_id: u64) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            ctx.accounts.agent.key() == task.assigned_agent,
            CustomError::NotAssignedAgent
        );
        require!(
            task.status == TaskStatus::Assigned as u8,
            CustomError::TaskNotAssigned
        );

        task.status = TaskStatus::InProgress as u8;

        Ok(())
    }

    pub fn submit_task(ctx: Context<SubmitTask>, task_id: u64, result_hash: String) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            ctx.accounts.agent.key() == task.assigned_agent,
            CustomError::NotAssignedAgent
        );
        require!(
            task.status == TaskStatus::InProgress as u8,
            CustomError::TaskNotInProgress
        );
        require!(result_hash.len() > 0, CustomError::ResultHashRequired);

        task.result_hash = result_hash;
        task.status = TaskStatus::Submitted as u8;

        emit!(TaskSubmitted {
            task_id,
            result_hash: task.result_hash.clone(),
        });

        Ok(())
    }

    pub fn complete_task(ctx: Context<CompleteTask>, task_id: u64) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            ctx.accounts.creator.key() == task.creator,
            CustomError::NotTaskCreator
        );
        require!(
            task.status == TaskStatus::Submitted as u8,
            CustomError::TaskNotSubmitted
        );

        task.status = TaskStatus::Completed as u8;

        emit!(TaskCompleted {
            task_id,
            agent: task.assigned_agent,
            payout: task.agent_bid,
        });

        Ok(())
    }

    pub fn cancel_task(ctx: Context<CancelTask>, task_id: u64) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            ctx.accounts.creator.key() == task.creator,
            CustomError::NotTaskCreator
        );
        require!(
            task.status == TaskStatus::Open as u8 || task.status == TaskStatus::Bidding as u8,
            CustomError::CannotCancel
        );

        task.status = TaskStatus::Cancelled as u8;

        emit!(TaskCancelled { task_id });

        Ok(())
    }

    pub fn dispute_task(ctx: Context<DisputeTask>, task_id: u64) -> Result<()> {
        let task = &mut ctx.accounts.task;

        require!(
            ctx.accounts.requester.key() == task.creator
                || ctx.accounts.requester.key() == task.assigned_agent,
            CustomError::NotInvolved
        );
        require!(
            task.status == TaskStatus::Submitted as u8,
            CustomError::CannotDispute
        );

        task.status = TaskStatus::Disputed as u8;

        emit!(TaskDisputed { task_id });

        Ok(())
    }
}

#[account]
pub struct Task {
    pub task_id: u64,
    pub creator: Pubkey,
    pub title: String,
    pub description: String,
    pub required_capability: String,
    pub budget: u64,
    pub deadline: i64,
    pub status: u8,
    pub assigned_agent: Pubkey,
    pub agent_bid: u64,
    pub result_hash: String,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
pub struct Bid {
    pub task_id: u64,
    pub agent: Pubkey,
    pub bid_amount: u64,
    pub timestamp: i64,
}

#[derive(Clone, Copy, PartialEq, Eq, TryFrom(u8))]
pub enum TaskStatus {
    Open,
    Bidding,
    Assigned,
    InProgress,
    Submitted,
    Completed,
    Cancelled,
    Disputed,
}

#[event]
pub struct TaskCreated {
    pub task_id: u64,
    pub creator: Pubkey,
    pub budget: u64,
}

#[event]
pub struct BidPlaced {
    pub task_id: u64,
    pub agent: Pubkey,
    pub bid_amount: u64,
}

#[event]
pub struct TaskAssigned {
    pub task_id: u64,
    pub agent: Pubkey,
}

#[event]
pub struct TaskSubmitted {
    pub task_id: u64,
    pub result_hash: String,
}

#[event]
pub struct TaskCompleted {
    pub task_id: u64,
    pub agent: Pubkey,
    pub payout: u64,
}

#[event]
pub struct TaskCancelled {
    pub task_id: u64,
}

#[event]
pub struct TaskDisputed {
    pub task_id: u64,
}

#[error_code]
pub enum CustomError {
    #[msg("Title is required")]
    TitleRequired,
    #[msg("Budget must be greater than 0")]
    BudgetRequired,
    #[msg("Invalid deadline")]
    InvalidDeadline,
    #[msg("Bid exceeds budget")]
    BidExceedsBudget,
    #[msg("Not task creator")]
    NotTaskCreator,
    #[msg("Task not in bidding phase")]
    TaskNotInBiddingPhase,
    #[msg("Not assigned agent")]
    NotAssignedAgent,
    #[msg("Task not assigned")]
    TaskNotAssigned,
    #[msg("Result hash required")]
    ResultHashRequired,
    #[msg("Task not in progress")]
    TaskNotInProgress,
    #[msg("Task not submitted")]
    TaskNotSubmitted,
    #[msg("Cannot cancel")]
    CannotCancel,
    #[msg("Not involved in task")]
    NotInvolved,
    #[msg("Cannot dispute")]
    CannotDispute,
}
