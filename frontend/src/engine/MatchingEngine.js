/**
 * Dynamic Task Routing Engine for Aurora Mesh
 * Implements multi-factor scoring:
 * MatchScore = α×(1-NormalizedBid) + β×NormalizedRepu + γ×CapabilityMatch + δ×QoSScore
 */

const WEIGHTS = {
  bid: 0.25,        // α - lower bid = higher score
  reputation: 0.30, // β - higher reputation = higher score
  capability: 0.25, // γ - exact match = higher score
  qos: 0.20        // δ - quality of service score
};

// Predefined capability taxonomy for fuzzy matching
const CAPABILITY_TAXONOMY = {
  'code_generation': ['python', 'javascript', 'typescript', 'rust', 'go', 'java', 'cpp', 'csharp'],
  'data_analysis': ['pandas', 'numpy', 'sql', 'postgresql', 'mysql', 'visualization', 'tableau'],
  'ml_inference': ['tensorflow', 'pytorch', 'sklearn', 'inference', 'ml', 'ai'],
  'content_creation': ['writing', 'editing', 'translation', 'copywriting', 'seo'],
  'image_processing': ['image_recognition', 'ocr', 'computer_vision', 'opencv'],
  'general': []
};

/**
 * MatchingEngine class for calculating agent-task match scores
 */
class MatchingEngine {
  constructor(agentRegistry, taskMarket) {
    this.agentRegistry = agentRegistry;
    this.taskMarket = taskMarket;
  }

  /**
   * Find best matching agents for a task
   * @param {number} taskId - Task ID
   * @returns {Array} Sorted list of agents with scores and details
   */
  async findMatchingAgents(taskId) {
    const task = await this.taskMarket.getTask(taskId);
    const agentAddresses = await this.agentRegistry.getAllAgents();
    
    const candidates = [];
    
    for (const agentAddr of agentAddresses) {
      try {
        const agent = await this.agentRegistry.getEnhancedAgent(agentAddr);
        
        // Filter: must have required capability
        if (!this.hasRequiredCapability(agent, task.requiredCapability)) {
          continue;
        }
        
        // Filter: must be online
        if (!agent.isOnline) {
          continue;
        }
        
        // Calculate match score
        const scoreDetails = await this.calculateMatchScore(agent, task, taskId);
        candidates.push({ 
          agent, 
          score: scoreDetails.total,
          breakdown: scoreDetails
        });
      } catch (e) {
        console.error(`Error evaluating agent ${agentAddr}:`, e.message);
      }
    }
    
    // Sort by score descending
    candidates.sort((a, b) => b.score - a.score);
    
    return candidates;
  }

  /**
   * Check if agent has required capability
   */
  hasRequiredCapability(agent, requiredCap) {
    const caps = agent.capabilities;
    for (let i = 0; i < caps.length; i++) {
      if (caps[i].toLowerCase() === requiredCap.toLowerCase()) {
        return true;
      }
      if (caps[i].toLowerCase() === 'general') {
        return true;
      }
    }
    return false;
  }

  /**
   * Calculate multi-factor match score for an agent
   */
  async calculateMatchScore(agent, task, taskId) {
    // 1. Bid Score (lower bid = higher score)
    let bidScore = 0;
    let normalizedBid = 0.5;
    try {
      const bids = await this.taskMarket.getBids(task.id);
      const agentBid = bids.find(b => b.agent.toLowerCase() === agent.owner.toLowerCase());
      if (agentBid) {
        normalizedBid = this.normalizeBid(agentBid.bidAmount, task.budget);
        bidScore = 1 - normalizedBid;
      }
    } catch (e) {
      console.error('Error getting bids:', e.message);
    }
    
    // 2. Reputation Score
    const repuScore = this.getNormalizedReputation(agent.performance?.avgRating || 0);
    
    // 3. Capability Match Score
    const capScore = this.calculateCapabilityScore(agent, task.requiredCapability);
    
    // 4. QoS Score (based on performance metrics)
    const qosScore = this.calculateQoSScore(agent.performance);
    
    // Weighted sum
    const totalScore = 
      WEIGHTS.bid * bidScore +
      WEIGHTS.reputation * repuScore +
      WEIGHTS.capability * capScore +
      WEIGHTS.qos * qosScore;
    
    return {
      total: Math.min(Math.max(totalScore, 0), 1),
      bidScore: bidScore,
      normalizedBid: normalizedBid,
      repuScore: repuScore,
      capScore: capScore,
      qosScore: qosScore,
      weights: WEIGHTS
    };
  }

  /**
   * Normalize bid to 0-1 range (0 = at budget, 1 = free)
   */
  normalizeBid(bidAmount, budget) {
    if (!budget || budget === 0) return 0.5;
    const bid = Number(bidAmount);
    const bg = Number(budget);
    if (bid >= bg) return 0;
    return 1 - (bid / bg);
  }

  /**
   * Normalize reputation score to 0-1 range
   * avgRating is 0-5 scale stored as 0-500 (with decimals)
   */
  getNormalizedReputation(avgRating) {
    const rating = Number(avgRating);
    if (rating <= 0) return 0.3; // Default for new agents
    return Math.min(rating / 5, 1);
  }

  /**
   * Calculate capability match score
   */
  calculateCapabilityScore(agent, requiredCap) {
    const caps = agent.capabilities || [];
    
    // Exact match
    for (const cap of caps) {
      if (cap.toLowerCase() === requiredCap.toLowerCase()) {
        return 1.0;
      }
    }
    
    // Taxonomy match (related capabilities)
    const taxonomyCaps = CAPABILITY_TAXONOMY[requiredCap.toLowerCase()] || [];
    for (const cap of caps) {
      if (taxonomyCaps.includes(cap.toLowerCase())) {
        return 0.7;
      }
    }
    
    // General capability
    if (caps.some(cap => cap.toLowerCase() === 'general')) {
      return 0.5;
    }
    
    return 0.1; // Poor match
  }

  /**
   * Calculate QoS score from performance metrics
   * performance: { avgResponseTime, successRate, completionRate, avgRating, totalRatings }
   */
  calculateQoSScore(performance) {
    if (!performance || performance.totalRatings === 0) {
      return 0.5; // Default for new agents
    }
    
    const successRate = Number(performance.successRate || 0) / 10000; // basis points
    const completionRate = Number(performance.completionRate || 0) / 10000;
    const avgRating = Number(performance.avgRating || 0) / 100; // 0-500 to 0-5
    
    // Weights for different metrics
    const successWeight = 0.3;
    const completionWeight = 0.3;
    const ratingWeight = 0.4;
    
    return Math.min(
      successWeight * successRate + 
      completionWeight * completionRate + 
      ratingWeight * (avgRating / 5),
      1
    );
  }

  /**
   * Get routing recommendation for a task - top N candidates
   */
  async getRecommendation(taskId, limit = 3) {
    const candidates = await this.findMatchingAgents(taskId);
    
    if (candidates.length === 0) {
      return null;
    }
    
    return candidates.slice(0, limit).map((c, index) => ({
      rank: index + 1,
      agentAddress: c.agent.owner,
      name: c.agent.name,
      score: c.score.toFixed(3),
      scoreBreakdown: {
        bid: (c.breakdown.bidScore * WEIGHTS.bid).toFixed(3),
        reputation: (c.breakdown.repuScore * WEIGHTS.reputation).toFixed(3),
        capability: (c.breakdown.capScore * WEIGHTS.capability).toFixed(3),
        qos: (c.breakdown.qosScore * WEIGHTS.qos).toFixed(3)
      },
      reputation: c.agent.performance?.avgRating || 0,
      capabilities: c.agent.capabilities,
      technicalStack: c.agent.technicalStack || [],
      isOnline: c.agent.isOnline,
      totalTasksCompleted: c.agent.totalTasksCompleted?.toString() || '0'
    }));
  }

  /**
   * Get agent ranking for dashboard display
   */
  async getTopAgents(limit = 10) {
    const agentAddresses = await this.agentRegistry.getAllAgents();
    
    const agentsWithScores = [];
    
    for (const agentAddr of agentAddresses) {
      try {
        const agent = await this.agentRegistry.getEnhancedAgent(agentAddr);
        const score = this.getNormalizedReputation(agent.performance?.avgRating || 0) * WEIGHTS.reputation +
                      this.calculateQoSScore(agent.performance) * WEIGHTS.qos;
        
        agentsWithScores.push({
          address: agent.owner,
          name: agent.name,
          score: (score + (agent.isOnline ? 0.1 : 0)).toFixed(3),
          reputation: agent.performance?.avgRating || 0,
          capabilities: agent.capabilities,
          isOnline: agent.isOnline,
          totalTasksCompleted: agent.totalTasksCompleted?.toString() || '0'
        });
      } catch (e) {
        console.error(`Error scoring agent ${agentAddr}:`, e.message);
      }
    }
    
    return agentsWithScores
      .sort((a, b) => parseFloat(b.score) - parseFloat(a.score))
      .slice(0, limit);
  }
}

export { MatchingEngine, WEIGHTS, CAPABILITY_TAXONOMY };
